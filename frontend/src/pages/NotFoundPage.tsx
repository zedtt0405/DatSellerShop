import { Link } from 'react-router'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function NotFoundPage() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-14 md:px-6 md:py-20">
      <div className="border border-ink bg-white p-8 text-center md:p-12">
        <span className="inline-block bg-neon px-3 py-1 text-sm font-bold tracking-[0.2em] text-ink">
          404
        </span>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-ink md:text-4xl">
          Không tìm thấy trang
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-ash">
          Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi trong DatSellerShop.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className={`inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
          >
            Về trang chủ
          </Link>
          <Link
            to="/shop"
            className={`inline-flex min-h-11 items-center border border-ink bg-white px-6 text-sm font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
          >
            Xem sản phẩm
          </Link>
        </div>
      </div>
    </section>
  )
}

export default NotFoundPage
