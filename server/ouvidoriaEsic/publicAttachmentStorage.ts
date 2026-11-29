/** Private storage boundary for citizen-provided documents. */
export interface PublicAttachmentLimits {
  readonly maximumFiles: number;
  readonly maximumFileBytes: number;
  readonly maximumTotalBytes: number;
  readonly allowedMimeTypes: readonly string[];
}

export interface ValidatedStagedAttachment {
  readonly id: string;
  readonly privateObjectKey: string;
  readonly originalName: string;
  readonly verifiedMimeType: string;
  readonly byteLength: number;
  readonly sha256: string;
  readonly temporaryOwnerHash: string;
  readonly expiresAt: Date;
}

export interface PublicAttachmentStorage {
  isConfigured?(): boolean;
  /**
   * Detect actual MIME/extension, normalize the filename, calculate SHA-256,
   * enforce per-file/count/aggregate quotas and stage privately.
   * Never accept a client-supplied checksum or public object URL as proof.
   */
  stageValidated(
    input: {
      readonly contents: Uint8Array;
      readonly originalName: string;
      readonly declaredMimeType: string;
      readonly temporaryOwnerHash: string;
    },
    limits: PublicAttachmentLimits,
  ): Promise<ValidatedStagedAttachment>;

  /**
   * Call only after the service verifies protocol + key and loads the owned
   * attachment record. The object key must come from that record, not the request.
   */
  openForManifestation(input: {
    readonly manifestationId: string;
    readonly attachmentId: string;
    readonly privateObjectKey: string;
  }): Promise<AsyncIterable<Uint8Array>>;

  /** Remove only unassociated staged objects belonging to this temporary owner. */
  discardStaged(input: {
    readonly attachmentIds: readonly string[];
    readonly temporaryOwnerHash: string;
  }): Promise<void>;
}

// Association of validated staged metadata with a manifestation must take place
// in the repository's atomic registration boundary, not as a separate store write.