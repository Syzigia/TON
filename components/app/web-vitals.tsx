"use client"

import { useReportWebVitals } from "next/web-vitals"

const trackedMetrics = new Set(["CLS", "INP", "LCP"])

export function WebVitals() {
  useReportWebVitals((metric) => {
    if (process.env.NODE_ENV !== "development") return
    if (!trackedMetrics.has(metric.name)) return

    console.info("[web-vitals]", {
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      route: window.location.pathname,
    })
  })

  return null
}
