import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { verifyVnPayReturn, type VnPayReturnResult } from '../api/checkout.ts'
import { formatVnd } from '../components/shop/productDisplay.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function VnPayReturnPage() {
  const location = useLocation()
  const [result, setResult] = useState<VnPayReturnResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!location.search) {
      return
    }
    const controller = new AbortController()
    verifyVnPayReturn(location.search, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setResult(res)
        }
      })
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') {
          return
        }
        setError(caught instanceof Error ? caught.message : 'Không xác thực được giao dịch VNPay.')
      })
    return () => controller.abort()
  }, [location.search])

  if (!location.search) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 md:px-6 md:py-16">
        <h1 className="text-2xl font-semibold text-ink">Kết quả thanh toán VNPay</h1>
        <p className="mt-3 text-sm text-ash">Không có thông tin giao dịch VNPay.</p>
        <Link to="/orders" className={`mt-6 inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink ${focusRing}`}>
          Xem đơn hàng
        </Link>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 md:px-6 md:py-16">
      <div className="border border-ink p-6">
        <p className="text-xs font-semibold tracking-wider text-ash uppercase">Cổng thanh toán VNPay</p>
        {!result && !error ? (
          <p className="mt-4 text-sm text-ash">Đang xác thực kết quả giao dịch với hệ thống...</p>
        ) : error ? (
          <>
            <h1 className="mt-2 text-2xl font-semibold text-ink">Xác thực thất bại</h1>
            <p className="mt-3 text-sm text-ink">{error}</p>
          </>
        ) : result ? (
          <>
            <h1 className="mt-2 text-2xl font-semibold text-ink">
              {result.success ? 'Thanh toán VNPay thành công' : 'Thanh toán VNPay chưa hoàn tất'}
            </h1>
            <p className={`mt-3 inline-block px-3 py-1 text-xs font-semibold ${result.success ? 'bg-neon text-ink' : 'bg-sun text-ink'}`}>
              {result.message}
            </p>
            <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
              {result.orderNumber ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ash">Mã đơn hàng</dt>
                  <dd className="font-mono font-semibold text-ink">{result.orderNumber}</dd>
                </div>
              ) : null}
              {result.paymentReference ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ash">Mã thanh toán</dt>
                  <dd className="font-mono text-ink">{result.paymentReference}</dd>
                </div>
              ) : null}
              {result.transactionNo ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ash">Mã giao dịch VNPay</dt>
                  <dd className="font-mono text-ink">{result.transactionNo}</dd>
                </div>
              ) : null}
              {result.amount > 0 ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ash">Số tiền</dt>
                  <dd className="font-semibold text-ink">{formatVnd(result.amount)}</dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-6 flex flex-wrap gap-3">
              {result.orderNumber ? (
                <Link
                  to={`/orders/${encodeURIComponent(result.orderNumber)}`}
                  className={`inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
                >
                  Xem đơn hàng
                </Link>
              ) : null}
              <Link
                to="/shop"
                className={`inline-flex min-h-11 items-center border border-ink px-6 text-sm font-semibold text-ink hover:bg-line ${focusRing}`}
              >
                Tiếp tục mua sắm
              </Link>
            </div>
          </>
        ) : null}
      </div>
    </section>
  )
}

export default VnPayReturnPage
