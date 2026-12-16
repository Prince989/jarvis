export function stateLabel(projectId: string): string {
  return `${projectId}/state.json`;
}

export function prdLabel(projectId: string): string {
  return `${projectId}/01_product/PRD.md`;
}

export function archLabel(projectId: string): string {
  return `${projectId}/02_architecture/ARCH.md`;
}

export function designLabel(projectId: string): string {
  return `${projectId}/03_design/DESIGN.md`;
}

export function buildInternalLabel(projectId: string, cycle: number): string {
  return `${projectId}/04_build/cycle-${cycle}/BUILD_INTERNAL.md`;
}

export function runtimeBriefLabel(projectId: string, cycle: number): string {
  return `${projectId}/04_build/cycle-${cycle}/RUNTIME_BRIEF.md`;
}

export function qaReportLabel(projectId: string, cycle: number): string {
  return `${projectId}/05_qa/cycle-${cycle}/QA_REPORT.md`;
}

export function qaTicketsLabel(projectId: string, cycle: number): string {
  return `${projectId}/05_qa/cycle-${cycle}/QA_TICKETS.json`;
}

export function releaseLabel(projectId: string): string {
  return `${projectId}/06_release/RELEASE_SIGNOFF.md`;
}
