/**
 * Public links are published through a signed-in OpenDesign Cloud workspace:
 * without one the daemon answers share-state with 409
 * WORKSPACE_IDENTITY_REQUIRED. A deployment that signs people in some other
 * way (the email verification-code sign-in) never has that identity, and
 * delete confirmations that waited for a share count would stay locked for
 * good. Without a workspace identity there are no links to read, so the
 * confirmations show none and let the delete go ahead. The daemon still stops
 * any public files it holds for a project before deleting it
 * (stopPublicFilesBeforeDelete).
 */
export const NO_WORKSPACE_ACTIVE_SHARE_COUNT = 0;
