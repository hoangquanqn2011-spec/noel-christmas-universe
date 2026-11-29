export interface Disposable {
  dispose(): void;
}

export class ResourceRegistry {
  private readonly resources = new Set<Disposable>();
  private disposed = false;

  register<T extends Disposable>(resource: T): T {
    if (this.disposed) {
      resource.dispose();
      return resource;
    }

    this.resources.add(resource);
    return resource;
  }

  disposeAll(): void {
    if (this.disposed) return;
    this.disposed = true;

    for (const resource of [...this.resources].reverse()) {
      try {
        resource.dispose();
      } catch (error) {
        console.error('Failed to dispose a resource.', error);
      }
    }

    this.resources.clear();
  }
}
