import { NextRequest, NextResponse } from 'next/server'

const allowedPaths = new Set([
  'public/time',
  'public/instruments',
  'public/open-interest',
  'market/trades',
  'market/history-trades',
  'market/candles',
  'market/history-candles',
])

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/')
  if (!allowedPaths.has(path)) return NextResponse.json({ error: 'Endpoint not allowed' }, { status: 404 })

  for (const host of ['www.okx.com', 'my.okx.com']) {
    const upstream = new URL(`https://${host}/api/v5/${path}`)
    upstream.search = request.nextUrl.search
    try {
      const response = await fetch(upstream, {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(6_500),
        headers: { Accept: 'application/json' },
      })
      if (response.status >= 500 || response.status === 403 || response.status === 451) continue
      const body = await response.text()
      return new Response(body, {
        status: response.status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          ...(response.headers.has('retry-after') ? { 'Retry-After': response.headers.get('retry-after')! } : {}),
        },
      })
    } catch {
      // Try the alternate public OKX host if the first is unreachable.
    }
  }
  return NextResponse.json({ error: 'OKX is temporarily unavailable' }, { status: 502 })
}
