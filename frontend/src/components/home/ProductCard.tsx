import { Link } from 'react-router'
import type { ProductCardResponse } from '../../api/catalog.ts'
import { formatVnd, hasValidSale, isDisplayableImageUrl } from '../shop/productDisplay.ts'

type ProductCardProps = {
  product: ProductCardResponse
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function ProductCard({ product }: ProductCardProps) {
  const imageUrl = isDisplayableImageUrl(product.primaryImageUrl) ? product.primaryImageUrl : null
  const onSale = hasValidSale(product.price, product.salePrice)

  return (
    <article className="group">
      <Link to={`/shop/${encodeURIComponent(product.slug)}`} className={`block ${focusRing}`}>
        <div className="overflow-hidden bg-line">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={product.name}
              loading="lazy"
              className="aspect-[3/4] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex aspect-[3/4] w-full items-center justify-center bg-line text-xs text-ash">
              Chưa có ảnh
            </div>
          )}
        </div>
        <p className="mt-3 text-xs text-ash">{product.brand.name}</p>
        <h3 className="mt-0.5 truncate text-sm font-medium text-ink">{product.name}</h3>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-sm font-semibold text-ink">{formatVnd(product.effectivePrice)}</span>
          {onSale ? <span className="text-xs text-ash line-through">{formatVnd(product.price)}</span> : null}
        </div>
      </Link>
    </article>
  )
}

export default ProductCard
