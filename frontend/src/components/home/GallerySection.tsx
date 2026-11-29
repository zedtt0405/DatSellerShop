import { Link } from 'react-router'
import type { ProductCardResponse } from '../../api/catalog.ts'
import { formatVnd, isDisplayableImageUrl } from '../shop/productDisplay.ts'

type GallerySectionProps = {
  products: ProductCardResponse[]
  loading?: boolean
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function GallerySection({ products, loading = false }: GallerySectionProps) {
  const items = products.filter((p) => isDisplayableImageUrl(p.primaryImageUrl))
  const marqueeItems = items.length > 0 ? [...items, ...items] : []

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 md:px-6 md:py-20">
      <h2 className="mb-8 text-center text-2xl font-semibold tracking-[0.18em] text-ink md:text-3xl">
        GALLERY
      </h2>

      {loading ? (
        <p className="text-center text-sm text-ash">Đang tải bộ sưu tập sản phẩm...</p>
      ) : items.length === 0 ? (
        <p className="text-center text-sm text-ash">Chưa có sản phẩm nào để hiển thị.</p>
      ) : (
        <div className="overflow-hidden">
          <div className="animate-gallery-marquee">
            {marqueeItems.map((product, index) => (
              <Link
                key={`${product.id}-${index}`}
                to={`/shop/${encodeURIComponent(product.slug)}`}
                aria-hidden={index >= items.length}
                tabIndex={index >= items.length ? -1 : undefined}
                className={`group mr-4 w-56 shrink-0 overflow-hidden border border-line bg-line sm:w-64 ${focusRing}`}
              >
                <img
                  src={product.primaryImageUrl ?? ''}
                  alt={product.name}
                  loading="lazy"
                  className="aspect-[3/4] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                />
                <div className="border-t border-line bg-white p-3">
                  <p className="truncate text-xs font-medium text-ink">{product.name}</p>
                  <p className="mt-0.5 text-xs font-semibold text-ash">{formatVnd(product.effectivePrice)}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

export default GallerySection
