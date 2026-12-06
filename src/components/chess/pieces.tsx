import React from "react";

export const PIECE_ASSET_VERSION = "v1";

export interface PieceAssetMeta {
  src: string;
  alt: string;
  width: number;
  height: number;
  size: string;
}

export const PIECE_ASSETS = {
  wP: { src: `/pieces/${PIECE_ASSET_VERSION}/wp.webp`, alt: "White pawn", width: 212, height: 256, size: "74%" },
  wN: { src: `/pieces/${PIECE_ASSET_VERSION}/wn.webp`, alt: "White knight", width: 171, height: 256, size: "86%" },
  wK: { src: `/pieces/${PIECE_ASSET_VERSION}/wk.webp`, alt: "White king", width: 171, height: 256, size: "86%" },
  wB: { src: `/pieces/${PIECE_ASSET_VERSION}/wb.webp`, alt: "White bishop", width: 256, height: 256, size: "86%" },
  wR: { src: `/pieces/${PIECE_ASSET_VERSION}/wr.webp`, alt: "White rook", width: 171, height: 256, size: "86%" },
  wQ: { src: `/pieces/${PIECE_ASSET_VERSION}/wq.webp`, alt: "White queen", width: 171, height: 256, size: "86%" },
  bP: { src: `/pieces/${PIECE_ASSET_VERSION}/bp.webp`, alt: "Black pawn", width: 256, height: 256, size: "86%" },
  bN: { src: `/pieces/${PIECE_ASSET_VERSION}/bn.webp`, alt: "Black knight", width: 256, height: 256, size: "86%" },
  bK: { src: `/pieces/${PIECE_ASSET_VERSION}/bk.webp`, alt: "Black king", width: 256, height: 256, size: "86%" },
  bB: { src: `/pieces/${PIECE_ASSET_VERSION}/bb.webp`, alt: "Black bishop", width: 256, height: 256, size: "86%" },
  bR: { src: `/pieces/${PIECE_ASSET_VERSION}/br.webp`, alt: "Black rook", width: 256, height: 256, size: "86%" },
  bQ: { src: `/pieces/${PIECE_ASSET_VERSION}/bq.webp`, alt: "Black queen", width: 256, height: 256, size: "86%" },
} as const satisfies Record<string, PieceAssetMeta>;

export type PieceCode = keyof typeof PIECE_ASSETS;

export const PIECE_PRELOAD_SRCS: readonly string[] = Object.values(PIECE_ASSETS).map(
  (piece) => piece.src,
);

const BASE_PIECE_STYLE: React.CSSProperties = {
  objectFit: "contain",
  pointerEvents: "none",
  display: "block",
  touchAction: "none",
  userSelect: "none",
  WebkitUserSelect: "none",
};

/**
 * Shared plain-`<img>` renderer for chess piece WebP sprites (board + promotion modal).
 */
export function PieceIcon({
  piece,
  size,
  alt,
  className,
  fetchPriority,
}: {
  piece: PieceCode;
  size?: number | string;
  alt?: string;
  className?: string;
  fetchPriority?: "high" | "low" | "auto";
}) {
  const asset = PIECE_ASSETS[piece];
  const resolvedSize = size ?? asset.size;

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={asset.src}
      alt={alt ?? asset.alt}
      width={asset.width}
      height={asset.height}
      loading="eager"
      decoding="async"
      fetchPriority={fetchPriority}
      draggable={false}
      className={className}
      style={{
        ...BASE_PIECE_STYLE,
        width: resolvedSize,
        height: resolvedSize,
        maxWidth: resolvedSize,
        maxHeight: resolvedSize,
      }}
    />
  );
}

const makePiece = (piece: PieceCode) =>
  function ChessPiece() {
    return (
      <div
        className="camp-piece-wrapper"
        style={{
          width: "100%",
          height: "100%",
          aspectRatio: "1 / 1",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxSizing: "border-box",
        }}
      >
        <PieceIcon piece={piece} fetchPriority="high" />
      </div>
    );
  };

export const customPieces = {
  wP: makePiece("wP"),
  wN: makePiece("wN"),
  wK: makePiece("wK"),
  wB: makePiece("wB"),
  wR: makePiece("wR"),
  wQ: makePiece("wQ"),
  bP: makePiece("bP"),
  bN: makePiece("bN"),
  bK: makePiece("bK"),
  bB: makePiece("bB"),
  bR: makePiece("bR"),
  bQ: makePiece("bQ"),
};
