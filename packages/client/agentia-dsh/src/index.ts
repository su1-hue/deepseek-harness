/**
 * agentiaDSH surface, node half. The empty apply exists so the plugin appears
 * in the host cordis.yml / Loader; the browser half owns the Agentia settings
 * section and the launcher menu row through exports["./client"], discovered
 * from the package.json dsh.client declaration. The share-request API routes
 * (request / decide / log / pending / policy) live in the companion host
 * package @agentia/dsh-agentia-host.
 */

/** Host plugin body — no host-side behavior for this surface plugin. */
export function apply(): void {}
