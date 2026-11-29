import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listProducts, type ProductCardResponse } from '../api/catalog.ts'
import CollectionSection from '../components/home/CollectionSection.tsx'
import GallerySection from '../components/home/GallerySection.tsx'
import HeroBanner from '../components/home/HeroBanner.tsx'
import ProductCard from '../components/home/ProductCard.tsx'

function HomePage() {
  const [products, setProducts] = useState<ProductCardResponse[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    listProducts({ sort: 'createdAt,desc', page: 0, size: 12 }, controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) {
          setProducts(page.content)
          setLoading(false)
        }
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') {
          return
        }
        setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const newArrivals = products.slice(0, 4)
  const galleryProducts = products.length > 4 ? products.slice(4) : products

  return (
    <>
      <HeroBanner />

      <section className="mx-auto max-w-7xl px-4 py-14 md:px-6 md:py-20">
        <h2 className="text-center text-2xl font-semibold tracking-[0.18em] text-ink md:text-3xl">
          NEW ARRIVAL
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm leading-6 text-ash">
          Những thiết kế mới nhất vừa lên kệ tại DatSellerShop.
        </p>

        {loading ? (
          <p className="mt-10 text-center text-sm text-ash">Đang tải sản phẩm mới...</p>
        ) : newArrivals.length === 0 ? (
          <p className="mt-10 text-center text-sm text-ash">Chưa có sản phẩm mới.</p>
        ) : (
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
            {newArrivals.map((product) => (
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

      <section className="bg-ash text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 md:grid-cols-5 md:px-6 md:py-16">
          <img
            src="/images/home/featured.jpg"
            alt="Phong cách đường phố DatSellerShop"
            loading="lazy"
            className="aspect-[4/3] w-full object-cover md:col-span-3"
          />
          <div className="md:col-span-2">
            <span className="mb-5 block h-1 w-12 bg-neon" aria-hidden="true" />
            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
              Đường phố, gọn và rõ
            </h2>
            <p className="mt-4 text-sm leading-6 text-white/85">
              Khám phá bộ sưu tập mới và trải nghiệm mặc thử trực tiếp trước khi mua với phòng thử đồ thông minh.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/shop"
                className="inline-flex min-h-11 items-center border border-white px-6 text-sm font-semibold text-white hover:border-neon hover:bg-neon hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon"
              >
                Xem sản phẩm
              </Link>
              <Link
                to="/try-on"
                className="inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon"
              >
                Thử đồ AI
              </Link>
            </div>
          </div>
        </div>
      </section>

      <CollectionSection />
      <GallerySection products={galleryProducts} loading={loading} />
    </>
  )
}

export default HomePage
