/* The error a front end shows the user: bad file, missing ROM, a breakpoint outside memory, and so on.
 * It lives apart from the Session so that the parts the Session drives (the debugger) throw the same type
 * without importing the Session. */
export class SessionError extends Error {}
// A file a front end was given that Session.loadFile, insertTape or the drives do not take: code 'bad-media' (no kind
// it takes there), 'not-a-listing' (run given for a file that is no BASIC listing)
export class FileLoadError extends SessionError { constructor(code, message) { super(message); this.code = code; } }
