import { Inject, Injectable } from '@nestjs/common';
import {
  type AgyExecutor,
  type CouncilRoundRecord,
  type CouncilRunRequest,
  type CouncilRunResult,
  type CouncilSeatSubmission,
  type ExecutionModelTier,
  type QuotaSnapshot,
} from '@jarvis/shared';
import { AlertDispatcherService } from '../alerts/alert-dispatcher.service.js';
import { AGY_EXECUTOR } from '../executor/executor.tokens.js';
import { QuotaGovernorService } from '../quota/quota-governor.service.js';
import { readCouncilPrompt } from './council-execute.js';
import { CouncilDiskStore } from './council-disk.store.js';
import { CouncilProtocolError } from './council.errors.js';
import {
  buildBlindSeatPrompt,
  buildSynthesisPrompt,
  parseSynthesisOutput,
  renderImplementMarkdown,
} from './council.prompts.js';
import { abortedResult, pausedResult } from './council.results.js';
import { validateCouncilRun } from './council.validate.js';

export type CouncilQuotaSource = () => Promise<readonly QuotaSnapshot[]> | readonly QuotaSnapshot[];

type RoundOutcome =
  | { readonly kind: 'stop'; readonly result: CouncilRunResult }
  | { readonly kind: 'round'; readonly record: CouncilRoundRecord };

@Injectable()
export class CouncilService {
  constructor(
    @Inject(AGY_EXECUTOR) private readonly executor: AgyExecutor,
    private readonly quota: QuotaGovernorService,
    private readonly alerts: AlertDispatcherService,
    private readonly disk: CouncilDiskStore,
  ) {}
  async run(request: CouncilRunRequest, getQuotaSnapshots: CouncilQuotaSource): Promise<CouncilRunResult> {
    const maxRounds = validateCouncilRun(request);
    if (request.signal?.aborted) {
      return abortedResult(request, []);
    }
    await this.disk.claimRunDir(request.runId);
    const rounds: CouncilRoundRecord[] = [];
    for (let round = 1; round <= maxRounds; round += 1) {
      const outcome = await this.runRound(request, round, rounds, getQuotaSnapshots);
      if (outcome.kind === 'stop') {
        return outcome.result;
      }
      rounds.push(outcome.record);
      if (outcome.record.consensusReached || round === maxRounds) {
        if (request.signal?.aborted) {
          return abortedResult(request, rounds);
        }
        return this.finish(request, rounds);
      }
    }
    throw new CouncilProtocolError('Council ended without a round.');
  }

  private async runRound(
    request: CouncilRunRequest,
    round: number,
    rounds: readonly CouncilRoundRecord[],
    getQuotaSnapshots: CouncilQuotaSource,
  ): Promise<RoundOutcome> {
    const priorSynthesis = round > 1 ? await this.disk.readSynthesis(request.runId, round - 1) : undefined;
    const submissions: CouncilSeatSubmission[] = [];
    for (const seat of request.seats) {
      const stop = await this.beforeCall(request, seat.model, rounds, getQuotaSnapshots);
      if (stop !== undefined) {
        return { kind: 'stop', result: stop };
      }
      const prompt = buildBlindSeatPrompt({
        topic: request.topic,
        problemStatement: request.problemStatement,
        role: seat.role,
        directive: seat.directive,
        round,
        priorSynthesis,
      });
      const taskRef = `council:${request.runId}:r${round}:${seat.seatId}`;
      const text = await readCouncilPrompt(this.executor, request, seat.model, taskRef, prompt);
      if (text === undefined) {
        return { kind: 'stop', result: abortedResult(request, rounds) };
      }
      const artifactPath = await this.disk.writeSeatSubmission(request.runId, round, seat.seatId, text);
      submissions.push({ seatId: seat.seatId, role: seat.role, model: seat.model, artifactPath });
    }
    const stop = await this.beforeCall(request, request.synthesizerModel, rounds, getQuotaSnapshots);
    if (stop !== undefined) {
      return { kind: 'stop', result: stop };
    }
    const artifacts = await this.disk.readRoundSubmissions(
      request.runId,
      round,
      request.seats.map((seat) => seat.seatId),
    );
    const synthesisPrompt = buildSynthesisPrompt({
      topic: request.topic,
      problemStatement: request.problemStatement,
      round,
      submissions: artifacts.map((artifact, index) => ({
        seatId: artifact.seatId,
        role: request.seats[index]?.role ?? artifact.seatId,
        body: artifact.body,
      })),
    });
    const synthesis = await readCouncilPrompt(
      this.executor,
      request,
      request.synthesizerModel,
      `council:${request.runId}:r${round}:synthesis`,
      synthesisPrompt,
    );
    if (synthesis === undefined) {
      return { kind: 'stop', result: abortedResult(request, rounds) };
    }
    const parsed = parseSynthesisOutput(synthesis);
    if (parsed.falsifiers.length === 0) {
      throw new CouncilProtocolError('Council synthesis is missing falsifiers.');
    }
    const synthesisArtifactPath = await this.disk.writeSynthesis(request.runId, round, synthesis);
    return {
      kind: 'round',
      record: {
        round,
        submissions,
        synthesisArtifactPath,
        falsifiers: parsed.falsifiers,
        consensusReached: parsed.consensusReached,
      },
    };
  }

  private async finish(
    request: CouncilRunRequest,
    rounds: readonly CouncilRoundRecord[],
  ): Promise<CouncilRunResult> {
    const last = rounds[rounds.length - 1];
    if (last === undefined || last.falsifiers.length === 0) {
      throw new CouncilProtocolError('Council synthesis is missing falsifiers.');
    }
    const finalSynthesis = await this.disk.readSynthesis(request.runId, last.round);
    const implementPath = await this.disk.writeImplement(
      request.runId,
      renderImplementMarkdown({
        runId: request.runId,
        departmentId: request.departmentId,
        topic: request.topic,
        rounds,
        finalSynthesis,
      }),
    );
    return {
      runId: request.runId,
      departmentId: request.departmentId,
      status: 'completed',
      roundsCompleted: rounds.length,
      implementPath,
      rounds,
    };
  }

  private async beforeCall(
    request: CouncilRunRequest,
    model: ExecutionModelTier,
    rounds: readonly CouncilRoundRecord[],
    getQuotaSnapshots: CouncilQuotaSource,
  ): Promise<CouncilRunResult | undefined> {
    if (request.signal?.aborted) {
      return abortedResult(request, rounds);
    }
    const snapshots = await Promise.resolve(getQuotaSnapshots());
    if (request.signal?.aborted) {
      return abortedResult(request, rounds);
    }
    const decision = this.quota.evaluate({
      departmentId: request.departmentId,
      requestedModel: model,
      snapshots,
      evaluatedAt: request.evaluatedAt,
    });
    if (decision.action === 'pause-checkpoint') {
      return pausedResult(request, rounds, decision.reason);
    }
    if (decision.action === 'trigger-fallback') {
      await this.alerts.notifyQuotaExhausted({
        departmentId: request.departmentId,
        cause: `Council quota exhausted. ${decision.reason}`,
        occurredAt: request.evaluatedAt,
      });
      return pausedResult(request, rounds, decision.reason);
    }
    return undefined;
  }
}

