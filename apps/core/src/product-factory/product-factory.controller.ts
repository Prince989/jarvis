import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Sse,
  UnprocessableEntityException,
  type MessageEvent,
} from '@nestjs/common';
import { isProductFactoryTerminalStatus, type ProductArtifactView, type ProductRunState } from '@jarvis/shared';
import { Observable, map } from 'rxjs';
import { ProductFactoryEventsHub } from './product-factory-events.hub.js';
import {
  ProductFactoryConflictError,
  ProductFactoryExecutionError,
  ProductFactoryNotFoundError,
  ProductFactoryProtocolError,
  ProductFactoryValidationError,
} from './product-factory.errors.js';
import { assertSafeProductId } from './product-factory.ids.js';
import { ProductFactoryService } from './product-factory.service.js';
import { validateCreateProductRun, validateExecuteProductRun } from './product-factory.validate.js';

@Controller('product-factory/runs')
export class ProductFactoryController {
  constructor(
    private readonly factory: ProductFactoryService,
    private readonly hub: ProductFactoryEventsHub,
  ) {}

  @Post()
  @HttpCode(201)
  create(@Body() body: unknown): Promise<ProductRunState> {
    return this.settle(this.createBody(body));
  }

  @Get()
  list(): Promise<readonly ProductRunState[]> {
    return this.settle(this.factory.listRuns());
  }

  @Sse(':projectId/events')
  events(@Param('projectId') projectId: string): Promise<Observable<MessageEvent>> {
    return this.openEvents(projectId);
  }

  @Get(':projectId/artifact')
  artifact(@Param('projectId') projectId: string, @Query('path') path: unknown): Promise<ProductArtifactView> {
    return this.settle(this.artifactBody(projectId, path));
  }

  @Get(':projectId')
  read(@Param('projectId') projectId: string): Promise<ProductRunState> {
    return this.settle(this.factory.getRun(projectId));
  }

  @Post(':projectId/execute')
  execute(@Param('projectId') projectId: string, @Body() body: unknown): Promise<ProductRunState> {
    return this.settle(this.executeBody(projectId, body));
  }

  private async createBody(body: unknown): Promise<ProductRunState> {
    return this.factory.createRun(validateCreateProductRun(body));
  }

  private async executeBody(projectId: string, body: unknown): Promise<ProductRunState> {
    return this.factory.executeRun(projectId, validateExecuteProductRun(body));
  }

  private async artifactBody(projectId: string, path: unknown): Promise<ProductArtifactView> {
    return this.factory.readRunArtifact(projectId, readArtifactPath(path));
  }

  private async openEvents(projectId: string): Promise<Observable<MessageEvent>> {
    try {
      assertSafeProductId(projectId, 'projectId');
      const run = await this.factory.getRun(projectId);
      return this.hub.frames(projectId, isProductFactoryTerminalStatus(run.status)).pipe(
        map((frame) => ({ data: frame.event, id: frame.id })),
      );
    } catch (error: unknown) {
      throw httpError(error);
    }
  }

  private async settle<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error: unknown) {
      throw httpError(error);
    }
  }
}

function readArtifactPath(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ProductFactoryValidationError('Product artifact path is required.');
  }
  return value;
}

function httpError(error: unknown): Error {
  if (error instanceof ProductFactoryValidationError) return new BadRequestException(error.message);
  if (error instanceof ProductFactoryNotFoundError) return new NotFoundException(error.message);
  if (error instanceof ProductFactoryConflictError) return new ConflictException(error.message);
  if (error instanceof ProductFactoryProtocolError) return new UnprocessableEntityException(error.message);
  if (error instanceof ProductFactoryExecutionError) return new BadGatewayException(error.message);
  return new BadGatewayException('Product run failed.');
}
