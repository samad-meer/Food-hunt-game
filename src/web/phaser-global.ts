// Artifact build only: Phaser comes from cdnjs as a global instead of the bundle.
export default (window as unknown as { Phaser: unknown }).Phaser;
