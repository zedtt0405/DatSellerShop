import { Link } from 'react-router'
import type { ProductCardResponse } from '../../api/catalog.ts'
import ProductCard from './ProductCard.tsx'

/**
 * NEW ARRIVAL: prefers ADMIN showcase picks; HomePage may pass catalog fallback when showcase is empty.
 * null = still loading.
 */
function NewArrivals({ products }: { products: ProductCardResponse[] | null }) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 md:px-6 md:py-20">
      <h2 className="text-center text-2xl font-semibold tracking-[0.18em] text-ink md:text-3xl">NEW ARRIVAL</h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-sm leading-6 text-ash">
        Những thiết kế mới nhất vừa lên kệ tại DatSellerShop.
      </p>
      {products === null ? (
        <p className="mt-10 text-center text-sm text-ash">Đang tải sản phẩm mới...</p>
      ) : products.length === 0 ? (
        <p className="mt-10 text-center text-sm text-ash">Chưa có sản phẩm mới.</p>
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
      <div className="mt-10 text-center">
        <Link
          to="/shop"
          className="inline-flex min-h-11 items-center border border-ink px-6 text-sm font-semibold text-ink hover:bg-ink hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Xem tất cả
        </Link>
      </div>
    </section>
  )
}

export default NewArrivals
