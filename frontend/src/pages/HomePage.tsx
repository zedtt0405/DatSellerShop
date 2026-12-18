import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listProducts, type ProductCardResponse } from '../api/catalog.ts'
import CollectionSection from '../components/home/CollectionSection.tsx'
import GallerySection from '../components/home/GallerySection.tsx'
import HeroBanner from '../components/home/HeroBanner.tsx'
import NewArrivals from '../components/home/NewArrivals.tsx'
import TrendHighlights from '../components/home/TrendHighlights.tsx'
import { useShowcase } from '../components/home/useShowcase.ts'

function HomePage() {
  const showcase = useShowcase()
  const [fallback, setFallback] = useState<ProductCardResponse[] | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    listProducts({ sort: 'createdAt,desc', page: 0, size: 12 }, controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) {
          setFallback(page.content)
        }
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') {
          return
        }
        if (!controller.signal.aborted) {
          setFallback([])
        }
      })
    return () => controller.abort()
  }, [])

  const showcaseReady = showcase !== null
  const fallbackReady = fallback !== null
  const newArrivals =
    showcaseReady && showcase.newArrivals.length > 0
      ? showcase.newArrivals
      : fallbackReady
        ? fallback.slice(0, 4)
        : null
  const galleryProducts =
    showcaseReady && showcase.gallery.length > 0
      ? showcase.gallery
      : fallbackReady
        ? fallback.length > 4
          ? fallback.slice(4)
          : fallback
        : null
  const galleryLoading = galleryProducts === null

  return (
    <>
      <HeroBanner />

      <NewArrivals products={newArrivals} />

      <TrendHighlights />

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
      <GallerySection products={galleryProducts ?? []} loading={galleryLoading} />
    </>
  )
}

export default HomePage
