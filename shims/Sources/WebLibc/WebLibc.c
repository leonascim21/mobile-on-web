// C functions apps use that the web SDK's C library leaves out.

/// A page is one process, so nothing else can hold the lock.
int flock(int descriptor, int operation) { return 0; }
