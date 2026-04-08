"use client"

import { memo, useState } from "react"
import { cn } from "@/lib/utils"

type ProgressiveImageProps = Omit<
  React.ImgHTMLAttributes<HTMLImageElement>,
  "className"
> & {
  placeholderSrc?: string
  containerClassName?: string
  containerStyle?: React.CSSProperties
  imageClassName?: string
}

export const ProgressiveImage = memo(function ProgressiveImage({
  src,
  alt,
  placeholderSrc,
  containerClassName,
  containerStyle,
  imageClassName,
  onLoad,
  onError,
  loading = "lazy",
  decoding = "async",
  fetchPriority = "auto",
  ...imgProps
}: ProgressiveImageProps) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <div
      className={cn("relative overflow-hidden", containerClassName)}
      style={containerStyle}
    >
      {placeholderSrc && !failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={placeholderSrc}
          alt=""
          aria-hidden
          decoding="async"
          loading="lazy"
          className={cn(
            "absolute inset-0 h-full w-full scale-105 object-cover blur-xl transition-opacity duration-500",
            loaded ? "opacity-0" : "opacity-100",
            imageClassName
          )}
        />
      )}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...imgProps}
        src={src}
        alt={alt}
        loading={loading}
        decoding={decoding}
        fetchPriority={fetchPriority}
        className={cn(
          "h-full w-full transition-opacity duration-500",
          placeholderSrc
            ? loaded
              ? "opacity-100"
              : "opacity-0"
            : "opacity-100",
          imageClassName
        )}
        onLoad={(event) => {
          setLoaded(true)
          onLoad?.(event)
        }}
        onError={(event) => {
          setFailed(true)
          onError?.(event)
        }}
      />
    </div>
  )
})
