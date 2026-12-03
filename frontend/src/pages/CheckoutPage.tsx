import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  AccountApiError,
  accountErrorMessage,
  createAddress,
  formatAddress,
  listAddresses,
  validateAddress,
  type AddressInput,
  type AddressResponse,
} from '../api/account.ts'
import AddressLocationSelects from '../components/shop/AddressLocationSelects.tsx'
import { getCart, hasCustomerRole, type CartItemResponse } from '../api/cart.ts'
import {
  CheckoutApiError,
  checkoutErrorMessage,
  createCheckout,
  createPayment,
  findCertainOrder,
  getOrder,
  getPayment,
  listRecentOrders,
  translateServer,
  validateVoucher,
  type CheckoutAttempt,
  type OrderDetail,
  type PaymentDetail,
  type PaymentMethod,
  type VoucherPreview,
} from '../api/checkout.ts'
import { useAuth } from '../auth/auth-context.ts'
import { useCart } from '../cart/cart-context.ts'
import { formatVnd } from '../components/shop/productDisplay.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

type Phase = 'form' | 'placing' | 'paying' | 'payment' | 'done' | 'unknown'

const ORDER_STATUS: Record<string, string> = {
  PENDING: 'Chờ xử lý',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang xử lý',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
  RETURNED: 'Đã trả',
}

const PAYMENT_STATUS: Record<string, string> = {
  PENDING: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  FAILED: 'Thanh toán thất bại',
  CANCELLED: 'Đã hủy thanh toán',
}

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  COD: 'Thanh toán khi nhận hàng (COD)',
  VNPAY: 'Thanh toán trực tuyến VNPay',
}

function optionLabel(item: CartItemResponse): string | null {
  const parts = [item.color?.name, item.size?.name].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(' · ') : null
}

function addressLabel(address: AddressResponse): string {
  return formatAddress(address)
}

const emptyAddressForm = (isDefault = false): AddressInput => ({
  recipientName: '',
  phoneNumber: '',
  province: '',
  district: '',
  ward: '',
  addressLine: '',
  isDefault,
})

function CheckoutPage() {
  const { user, isInitializing } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (isInitializing || user) {
      return
    }
    const timer = window.setTimeout(() => {
      if (window.location.pathname === '/checkout') {
        navigate('/login', { replace: true, state: { from: '/checkout' } })
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isInitializing, user, navigate])

  if (isInitializing) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6">
        <div className="border border-line p-8 text-center">
          <p className="text-sm text-ash">Đang kiểm tra phiên đăng nhập...</p>
        </div>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6">
        <div className="border border-line p-8 text-center">
          <p className="text-sm text-ash">Đang chuyển đến trang đăng nhập...</p>
        </div>
      </section>
    )
  }

  if (!hasCustomerRole(user.roles)) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
        <div className="max-w-xl border border-ink p-6 md:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Thanh toán</h1>
          <p className="mt-3 text-sm leading-6 text-ash">
            Tính năng đặt hàng chỉ áp dụng cho tài khoản khách hàng. Phiên đăng nhập của {user.fullName} vẫn được giữ nguyên.
          </p>
          <Link to="/shop" className={`mt-6 inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink ${focusRing}`}>
            Quay lại cửa hàng
          </Link>
        </div>
      </section>
    )
  }

  return <CheckoutDesk key={user.id} />
}

function CheckoutDesk() {
  const { getAccessToken, expireSession } = useAuth()
  const { cart, isLoading, reload } = useCart()
  const [addresses, setAddresses] = useState<AddressResponse[] | null>(null)
  const [addressError, setAddressError] = useState<string | null>(null)
  const [addressId, setAddressId] = useState<number | null>(null)
  const [showNewAddress, setShowNewAddress] = useState(false)
  const [newAddress, setNewAddress] = useState<AddressInput>(() => emptyAddressForm(false))
  const [newAddressError, setNewAddressError] = useState<string | null>(null)
  const [savingAddress, setSavingAddress] = useState(false)
  const [method, setMethod] = useState<PaymentMethod | null>(null)
  const [voucherCode, setVoucherCode] = useState('')
  const [voucherPreview, setVoucherPreview] = useState<VoucherPreview | null>(null)
  const [voucherError, setVoucherError] = useState<string | null>(null)
  const [checkingVoucher, setCheckingVoucher] = useState(false)
  const [note, setNote] = useState('')
  const [phase, setPhase] = useState<Phase>('form')
  const [formError, setFormError] = useState<string | null>(null)
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [payment, setPayment] = useState<PaymentDetail | null>(null)
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const [unknownNote, setUnknownNote] = useState<string | null>(null)
  const [checkingOrder, setCheckingOrder] = useState(false)
  const checkoutLock = useRef(false)
  const attemptRef = useRef<CheckoutAttempt | null>(null)
  const voucherSeq = useRef(0)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      return
    }
    const controller = new AbortController()
    let active = true
    void listAddresses(token, controller.signal)
      .then((next) => {
        if (!active || getAccessToken() !== token) {
          return
        }
        setAddresses(next)
        setAddressId((current) => current ?? next.find((item) => item.isDefault)?.id ?? next[0]?.id ?? null)
        setAddressError(null)
      })
      .catch((caught: unknown) => {
        if (!active || isAbort(caught)) {
          return
        }
        if (caught instanceof AccountApiError && caught.status === 401 && getAccessToken() === token) {
          expireSession(token)
        }
        setAddressError(accountErrorMessage(caught, 'Không tải được danh sách địa chỉ.'))
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [expireSession, getAccessToken])

  const selected = addresses?.find((item) => item.id === addressId) ?? null
  const cartReady = cart != null && !isLoading
  const hasItems = cartReady && cart.items.length > 0
  const hasUnavailable = cartReady && cart.items.some((item) => !item.available)
  const noteTooLong = note.trim().length > 500
  const formLocked = phase !== 'form'
  const estimatedTotal = voucherPreview ? voucherPreview.totalAfterDiscount : (cart?.subtotal ?? 0)

  function openNewAddressForm() {
    setNewAddress(emptyAddressForm(!addresses || addresses.length === 0))
    setNewAddressError(null)
    setShowNewAddress(true)
  }

  async function saveNewAddress(event: FormEvent) {
    event.preventDefault()
    if (savingAddress || formLocked) {
      return
    }
    const validation = validateAddress(newAddress)
    if (validation) {
      setNewAddressError(validation)
      return
    }
    const token = getAccessToken()
    if (!token) {
      return
    }
    setSavingAddress(true)
    setNewAddressError(null)
    try {
      const created = await createAddress(token, {
        ...newAddress,
        recipientName: newAddress.recipientName.trim(),
        phoneNumber: newAddress.phoneNumber.trim(),
        province: newAddress.province.trim(),
        district: newAddress.district.trim(),
        ward: newAddress.ward.trim(),
        addressLine: newAddress.addressLine.trim(),
      })
      if (getAccessToken() !== token) {
        return
      }
      const nextList = await listAddresses(token)
      if (getAccessToken() !== token) {
        return
      }
      setAddresses(nextList)
      setAddressId(created.id)
      setShowNewAddress(false)
      setNewAddress(emptyAddressForm(false))
    } catch (caught) {
      if (caught instanceof AccountApiError && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
      }
      setNewAddressError(accountErrorMessage(caught, 'Không thêm được địa chỉ mới.'))
    } finally {
      setSavingAddress(false)
    }
  }

  async function checkVoucher() {
    const code = voucherCode.trim()
    if (!code || checkingVoucher) {
      return
    }
    const token = getAccessToken()
    if (!token) {
      return
    }
    const seq = ++voucherSeq.current
    setCheckingVoucher(true)
    setVoucherError(null)
    try {
      const preview = await validateVoucher(token, code)
      if (seq !== voucherSeq.current || getAccessToken() !== token) {
        return
      }
      setVoucherPreview(preview)
    } catch (caught) {
      if (seq !== voucherSeq.current || isAbort(caught)) {
        return
      }
      if (caught instanceof CheckoutApiError && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
      }
      setVoucherPreview(null)
      setVoucherError(checkoutErrorMessage(caught, 'Không kiểm tra được mã giảm giá.'))
    } finally {
      if (seq === voucherSeq.current) {
        setCheckingVoucher(false)
      }
    }
  }

  async function placeOrder() {
    if (checkoutLock.current || phase !== 'form') {
      return
    }
    const token = getAccessToken()
    if (!token || !selected || !method || !cart || cart.items.length === 0 || noteTooLong) {
      setFormError('Vui lòng chọn địa chỉ giao hàng, kiểm tra giỏ hàng và chọn phương thức thanh toán.')
      return
    }
    const code = voucherCode.trim()
    const customerNote = note.trim()
    checkoutLock.current = true
    setFormError(null)
    setPhase('placing')
    attemptRef.current = {
      startedAtMs: Date.now(),
      address: {
        recipientName: selected.recipientName,
        phoneNumber: selected.phoneNumber,
        province: selected.province,
        district: selected.district,
        ward: selected.ward,
        addressLine: selected.addressLine,
      },
      lines: cart.items.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
      voucherCode: code.length > 0 ? code : null,
      customerNote: customerNote.length > 0 ? customerNote : null,
    }
    try {
      const created = await createCheckout(token, {
        addressId: selected.id,
        voucherCode: code.length > 0 ? code : undefined,
        customerNote: customerNote.length > 0 ? customerNote : undefined,
      })
      if (getAccessToken() !== token) {
        return
      }
      setOrder(created)
      void reload()
      await pay(token, created.orderNumber, method)
    } catch (caught) {
      if (getAccessToken() !== token && !(caught instanceof CheckoutApiError && caught.status === 401)) {
        return
      }
      if (caught instanceof CheckoutApiError && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
      }
      if (caught instanceof CheckoutApiError && caught.status === 0) {
        setPhase('unknown')
        setUnknownNote('Chưa xác định được trạng thái đơn hàng. Hệ thống không tự gửi lại để tránh trùng đơn.')
        return
      }
      checkoutLock.current = false
      setPhase('form')
      setFormError(checkoutErrorMessage(caught, 'Không đặt được đơn hàng.'))
    }
  }

  async function pay(token: string, orderNumber: string, nextMethod: PaymentMethod) {
    setPhase('paying')
    setPaymentError(null)
    try {
      const created = await createPayment(token, orderNumber, nextMethod)
      if (getAccessToken() !== token) {
        return
      }
      setPayment(created)
      setPhase('done')
      if (created.method === 'VNPAY' && created.qrContent) {
        window.location.assign(created.qrContent)
      }
    } catch (caught) {
      if (caught instanceof CheckoutApiError && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
      }
      setPaymentError(checkoutErrorMessage(caught, 'Đơn đã tạo, nhưng chưa khởi tạo được thanh toán. Vui lòng thử lại thanh toán.'))
      setPhase('payment')
    }
  }

  async function retryPayment() {
    const token = getAccessToken()
    if (!token || !order || !method || phase !== 'payment') {
      return
    }
    await pay(token, order.orderNumber, method)
  }

  async function reconcile() {
    const token = getAccessToken()
    const attempt = attemptRef.current
    if (!token || !attempt || checkingOrder || phase !== 'unknown') {
      return
    }
    setCheckingOrder(true)
    setUnknownNote(null)
    try {
      const summaries = await listRecentOrders(token)
      const details = await Promise.all(summaries.map((item) => getOrder(token, item.orderNumber)))
      const currentCart = await reloadCart(token)
      if (getAccessToken() !== token) {
        return
      }
      const certain = findCertainOrder(details, currentCart, attempt, Date.now())
      if (!certain) {
        setUnknownNote(
          currentCart > 0
            ? 'Chưa xác định. Giỏ vẫn còn hàng và chưa tìm thấy đơn khớp đủ chắc chắn. Không gửi lại đơn.'
            : 'Chưa xác định. Không đủ dữ kiện gắn với một đơn hàng cụ thể.',
        )
        return
      }
      setOrder(certain)
      const existing = await getPayment(token, certain.orderNumber)
      if (getAccessToken() !== token) {
        return
      }
      void reload()
      if (existing) {
        setPayment(existing)
        setPhase('done')
        return
      }
      setPhase('payment')
      setPaymentError('Đã xác định đơn hàng vừa tạo nhưng chưa có giao dịch thanh toán. Vui lòng khởi tạo thanh toán.')
    } catch (caught) {
      if (caught instanceof CheckoutApiError && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
      }
      setUnknownNote(checkoutErrorMessage(caught, 'Chưa đối chiếu được đơn hàng. Không gửi lại đơn.'))
    } finally {
      setCheckingOrder(false)
    }
  }

  async function resumeAfterMiss() {
    const token = getAccessToken()
    const attempt = attemptRef.current
    if (!token || !attempt || phase !== 'unknown') {
      return
    }
    try {
      const summaries = await listRecentOrders(token)
      const details = await Promise.all(summaries.map((item) => getOrder(token, item.orderNumber)))
      const currentCart = await reloadCart(token)
      const certain = findCertainOrder(details, currentCart, attempt, Date.now())
      if (certain || currentCart === 0) {
        setUnknownNote('Không thể quay lại biểu mẫu vì giỏ đã trống hoặc đơn đã tồn tại. Vui lòng dùng nút Đối chiếu đơn hàng.')
        return
      }
      checkoutLock.current = false
      attemptRef.current = null
      setPhase('form')
      setUnknownNote(null)
    } catch (caught) {
      if (caught instanceof CheckoutApiError && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
      }
      setUnknownNote('Chưa thể đối chiếu giỏ hàng và đơn hàng lúc này.')
    }
  }

  const isCompletedStep = phase === 'done'

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
      {/* Header & Progress */}
      <div className="border-b border-line pb-6">
        <nav aria-label="Tiến trình đặt hàng" className="flex flex-wrap items-center gap-2 text-xs font-medium text-ash">
          <Link to="/cart" className={`hover:text-ink hover:underline ${focusRing}`}>
            Giỏ hàng
          </Link>
          <span aria-hidden="true">/</span>
          <span className={!isCompletedStep ? 'bg-neon px-2 py-0.5 font-semibold text-ink' : 'text-ink'}>
            Thanh toán
          </span>
          <span aria-hidden="true">/</span>
          <span className={isCompletedStep ? 'bg-neon px-2 py-0.5 font-semibold text-ink' : 'text-ash'}>
            Hoàn tất
          </span>
        </nav>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-4xl">Thanh toán đơn hàng</h1>
            <p className="mt-1.5 text-sm text-ash">
              Chọn địa chỉ nhận hàng và phương thức thanh toán phù hợp để hoàn tất đơn.
            </p>
          </div>
          {cart && cart.items.length > 0 && (phase === 'form' || phase === 'placing') ? (
            <Link
              to="/cart"
              className={`inline-flex items-center gap-1.5 text-sm font-semibold text-ink underline underline-offset-4 hover:text-ash ${focusRing}`}
            >
              Chỉnh sửa giỏ hàng ({cart.totalQuantity})
            </Link>
          ) : null}
        </div>
      </div>

      {/* Empty cart gate when in form phase */}
      {(phase === 'form' || phase === 'placing') && !isLoading && cart && cart.items.length === 0 ? (
        <div className="mt-8 border border-line bg-neutral-50/60 p-8 text-center md:p-12">
          <p className="text-base font-semibold text-ink">Giỏ hàng của bạn đang trống</p>
          <p className="mt-2 text-sm text-ash">Hãy thêm sản phẩm vào giỏ trước khi tiến hành thanh toán.</p>
          <Link
            to="/shop"
            className={`mt-6 inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
          >
            Khám phá sản phẩm
          </Link>
        </div>
      ) : null}

      {/* Main 2-column Checkout Form */}
      {(phase === 'form' || phase === 'placing') && (isLoading || (cart && cart.items.length > 0)) ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
          {/* Left Column: Steps 01 - 03 */}
          <div className="min-w-0 space-y-8">
            {/* Step 01: Shipping Address */}
            <section aria-labelledby="checkout-step-address" className="border border-line bg-white p-5 md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-7 w-7 items-center justify-center bg-ink text-xs font-bold text-white">
                    01
                  </span>
                  <h2 id="checkout-step-address" className="text-base font-semibold text-ink md:text-lg">
                    Địa chỉ giao hàng
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {addresses && addresses.length > 0 && !showNewAddress ? (
                    <button
                      type="button"
                      disabled={formLocked}
                      onClick={openNewAddressForm}
                      className={`text-xs font-semibold text-ink underline underline-offset-4 hover:text-ash disabled:opacity-50 ${focusRing}`}
                    >
                      + Thêm địa chỉ mới
                    </button>
                  ) : null}
                  <Link
                    to="/addresses"
                    className={`text-xs font-medium text-ash underline underline-offset-4 hover:text-ink ${focusRing}`}
                  >
                    Quản lý sổ địa chỉ
                  </Link>
                </div>
              </div>

              {addressError ? (
                <p className="mt-4 border border-ink bg-sun/30 px-3 py-2.5 text-sm text-ink" role="alert">
                  {addressError}
                </p>
              ) : null}

              {!addresses && !addressError ? (
                <p className="mt-4 text-sm text-ash">Đang tải sổ địa chỉ...</p>
              ) : null}

              {addresses && addresses.length === 0 && !showNewAddress ? (
                <div className="mt-4 border border-dashed border-line p-5 text-sm">
                  <p className="font-medium text-ink">Bạn chưa có địa chỉ giao hàng nào.</p>
                  <button
                    type="button"
                    disabled={formLocked}
                    onClick={openNewAddressForm}
                    className={`mt-3 inline-flex min-h-10 items-center bg-neon px-4 text-xs font-semibold text-ink hover:bg-neon/80 disabled:opacity-50 ${focusRing}`}
                  >
                    + Thêm địa chỉ mới
                  </button>
                </div>
              ) : null}

              {showNewAddress ? (
                <form onSubmit={(event) => void saveNewAddress(event)} className="mt-4 border border-ink bg-neutral-50/70 p-4 md:p-5">
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                    <h3 className="text-sm font-semibold text-ink">Thêm địa chỉ giao hàng mới</h3>
                    <button
                      type="button"
                      disabled={savingAddress}
                      onClick={() => {
                        setShowNewAddress(false)
                        setNewAddressError(null)
                      }}
                      className={`text-xs font-semibold text-ash underline hover:text-ink ${focusRing}`}
                    >
                      Đóng
                    </button>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-ink">
                      Họ tên người nhận
                      <input
                        value={newAddress.recipientName}
                        maxLength={100}
                        disabled={savingAddress}
                        placeholder="Nguyễn Văn A"
                        onChange={(event) => setNewAddress((prev) => ({ ...prev, recipientName: event.target.value }))}
                        className={`mt-1.5 min-h-10 w-full border border-line bg-white px-3 text-sm font-normal text-ink ${focusRing}`}
                      />
                    </label>
                    <label className="block text-xs font-semibold text-ink">
                      Số điện thoại
                      <input
                        value={newAddress.phoneNumber}
                        maxLength={20}
                        disabled={savingAddress}
                        placeholder="0901234567"
                        onChange={(event) => setNewAddress((prev) => ({ ...prev, phoneNumber: event.target.value }))}
                        className={`mt-1.5 min-h-10 w-full border border-line bg-white px-3 text-sm font-normal text-ink ${focusRing}`}
                      />
                    </label>
                    <AddressLocationSelects
                      province={newAddress.province}
                      ward={newAddress.ward}
                      disabled={savingAddress}
                      onChangeProvince={(province) => setNewAddress((prev) => ({ ...prev, province, district: '-' }))}
                      onChangeWard={(ward) => setNewAddress((prev) => ({ ...prev, ward }))}
                    />
                    <label className="block text-xs font-semibold text-ink sm:col-span-2">
                      Địa chỉ cụ thể (Số nhà, tên đường)
                      <input
                        value={newAddress.addressLine}
                        maxLength={255}
                        disabled={savingAddress}
                        placeholder="123 Lê Lợi"
                        onChange={(event) => setNewAddress((prev) => ({ ...prev, addressLine: event.target.value }))}
                        className={`mt-1.5 min-h-10 w-full border border-line bg-white px-3 text-sm font-normal text-ink ${focusRing}`}
                      />
                    </label>
                  </div>

                  <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={newAddress.isDefault}
                      disabled={savingAddress}
                      onChange={(event) => setNewAddress((prev) => ({ ...prev, isDefault: event.target.checked }))}
                      className="accent-ink"
                    />
                    Đặt làm địa chỉ mặc định
                  </label>

                  {newAddressError ? (
                    <p className="mt-3 border border-ink bg-sun/40 px-3 py-2 text-xs font-medium text-ink" role="alert">
                      {newAddressError}
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <button
                      type="submit"
                      disabled={savingAddress}
                      className={`inline-flex min-h-10 items-center bg-neon px-4 text-xs font-semibold text-ink hover:bg-neon/80 disabled:bg-line ${focusRing}`}
                    >
                      {savingAddress ? 'Đang lưu...' : 'Lưu & Chọn địa chỉ này'}
                    </button>
                    <button
                      type="button"
                      disabled={savingAddress}
                      onClick={() => {
                        setShowNewAddress(false)
                        setNewAddressError(null)
                      }}
                      className={`inline-flex min-h-10 items-center border border-ink bg-white px-4 text-xs font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
                    >
                      Hủy
                    </button>
                  </div>
                </form>
              ) : null}

              {addresses && addresses.length > 0 ? (
                <fieldset className="mt-4 grid gap-3 sm:grid-cols-2">
                  <legend className="sr-only">Chọn địa chỉ đã lưu</legend>
                  {addresses.map((item) => {
                    const isSelected = addressId === item.id
                    return (
                      <label
                        key={item.id}
                        className={`relative flex cursor-pointer items-start gap-3 border p-4 text-sm transition-colors ${
                          isSelected
                            ? 'border-ink bg-ink/[0.02] ring-1 ring-ink'
                            : 'border-line bg-white hover:border-ash'
                        } ${formLocked ? 'cursor-not-allowed opacity-70' : ''}`}
                      >
                        <input
                          type="radio"
                          name="address"
                          className="mt-1 accent-ink"
                          checked={isSelected}
                          disabled={formLocked}
                          onChange={() => setAddressId(item.id)}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-ink">{item.recipientName}</span>
                            {item.isDefault ? (
                              <span className="bg-neon px-1.5 py-0.5 text-[11px] font-semibold text-ink">
                                Mặc định
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs font-medium text-ash">{item.phoneNumber}</p>
                          <p className="mt-1.5 text-xs leading-5 text-ash">{addressLabel(item)}</p>
                        </div>
                      </label>
                    )
                  })}
                </fieldset>
              ) : null}
            </section>

            {/* Step 02: Payment Method (COD & VNPAY only) */}
            <section aria-labelledby="checkout-step-payment" className="border border-line bg-white p-5 md:p-6">
              <div className="flex items-center gap-3 border-b border-line pb-4">
                <span className="inline-flex h-7 w-7 items-center justify-center bg-ink text-xs font-bold text-white">
                  02
                </span>
                <h2 id="checkout-step-payment" className="text-base font-semibold text-ink md:text-lg">
                  Phương thức thanh toán
                </h2>
              </div>

              <fieldset className="mt-4 grid gap-3 sm:grid-cols-2">
                <legend className="sr-only">Chọn phương thức thanh toán</legend>

                {/* COD */}
                <label
                  className={`flex cursor-pointer items-start gap-3.5 border p-4 transition-colors ${
                    method === 'COD'
                      ? 'border-ink bg-neon/15 ring-1 ring-ink'
                      : 'border-line bg-white hover:border-ash'
                  } ${formLocked ? 'cursor-not-allowed opacity-70' : ''}`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    className="mt-1 accent-ink"
                    checked={method === 'COD'}
                    disabled={formLocked}
                    onChange={() => setMethod('COD')}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">Thanh toán khi nhận hàng</span>
                      <span className="border border-line bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-ink">
                        COD
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-ash">
                      Thanh toán trực tiếp bằng tiền mặt cho nhân viên giao hàng khi nhận kiện.
                    </p>
                  </div>
                </label>

                {/* VNPAY */}
                <label
                  className={`flex cursor-pointer items-start gap-3.5 border p-4 transition-colors ${
                    method === 'VNPAY'
                      ? 'border-ink bg-neon/15 ring-1 ring-ink'
                      : 'border-line bg-white hover:border-ash'
                  } ${formLocked ? 'cursor-not-allowed opacity-70' : ''}`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    className="mt-1 accent-ink"
                    checked={method === 'VNPAY'}
                    disabled={formLocked}
                    onChange={() => setMethod('VNPAY')}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">Thanh toán qua VNPay</span>
                      <span className="bg-ink px-2 py-0.5 text-[11px] font-semibold text-neon">
                        VNPay
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-ash">
                      Thẻ ATM nội địa, thẻ quốc tế, VNPAY-QR và ví điện tử. Tự động xác nhận ngay sau khi thanh toán.
                    </p>
                  </div>
                </label>
              </fieldset>
            </section>

            {/* Step 03: Order Note */}
            <section aria-labelledby="checkout-step-note" className="border border-line bg-white p-5 md:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-7 w-7 items-center justify-center bg-ink text-xs font-bold text-white">
                    03
                  </span>
                  <h2 id="checkout-step-note" className="text-base font-semibold text-ink md:text-lg">
                    Ghi chú đơn hàng
                  </h2>
                </div>
                <span className="text-xs text-ash">{note.trim().length}/500</span>
              </div>

              <label className="mt-4 block">
                <span className="sr-only">Ghi chú cho người bán hoặc đơn vị vận chuyển</span>
                <textarea
                  value={note}
                  maxLength={500}
                  disabled={formLocked}
                  placeholder="Ví dụ: Giao giờ hành chính, gọi trước khi giao hàng..."
                  onChange={(event) => setNote(event.target.value)}
                  className={`min-h-24 w-full border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ash/60 ${focusRing}`}
                />
              </label>
              {noteTooLong ? (
                <p className="mt-2 text-xs font-medium text-ink" role="alert">
                  Ghi chú tối đa 500 ký tự.
                </p>
              ) : null}
            </section>
          </div>

          {/* Right Column: Sticky Order Summary */}
          <aside className="border border-ink bg-white p-5 md:p-6 lg:sticky lg:top-6">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <h2 className="text-base font-semibold text-ink md:text-lg">Tóm tắt đơn hàng</h2>
              {cart ? (
                <span className="bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-ink">
                  {cart.totalQuantity} sản phẩm
                </span>
              ) : null}
            </div>

            {/* Cart Items Preview */}
            {isLoading && !cart ? (
              <p className="py-6 text-sm text-ash">Đang tải sản phẩm trong giỏ...</p>
            ) : null}

            {cart && cart.items.length > 0 ? (
              <ul className="max-h-72 divide-y divide-line overflow-y-auto pr-1">
                {cart.items.map((item) => (
                  <li key={item.id} className="flex gap-3 py-3.5">
                    <div className="h-16 w-14 shrink-0 overflow-hidden border border-line bg-neutral-100">
                      {item.product.primaryImageUrl ? (
                        <img
                          src={item.product.primaryImageUrl}
                          alt={item.product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] text-ash">
                          Ảnh
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{item.product.name}</p>
                      {optionLabel(item) ? (
                        <p className="mt-0.5 text-xs text-ash">{optionLabel(item)}</p>
                      ) : null}
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="text-ash">
                          {item.quantity} × {formatVnd(item.unitPrice)}
                        </span>
                        <span className="font-semibold text-ink">{formatVnd(item.lineSubtotal)}</span>
                      </div>
                      {!item.available ? (
                        <p className="mt-1.5 inline-block bg-sun px-2 py-0.5 text-[11px] font-semibold text-ink">
                          Sản phẩm hiện không khả dụng
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}

            {/* Voucher Box */}
            <div className="border-t border-line pt-4">
              <label htmlFor="checkout-voucher-input" className="block text-xs font-semibold uppercase tracking-wide text-ash">
                Mã giảm giá
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="checkout-voucher-input"
                  value={voucherCode}
                  maxLength={40}
                  disabled={formLocked}
                  placeholder="Nhập mã ưu đãi..."
                  onChange={(event) => {
                    setVoucherCode(event.target.value)
                    setVoucherPreview(null)
                    setVoucherError(null)
                  }}
                  className={`min-h-10 min-w-0 flex-1 border border-line bg-white px-3 text-sm text-ink placeholder:text-ash/60 ${focusRing}`}
                />
                <button
                  type="button"
                  className={`inline-flex min-h-10 shrink-0 items-center border border-ink px-3.5 text-xs font-semibold text-ink hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
                  disabled={formLocked || checkingVoucher || voucherCode.trim().length === 0}
                  onClick={() => void checkVoucher()}
                >
                  {checkingVoucher ? 'Đang kiểm...' : 'Áp dụng'}
                </button>
              </div>
              {voucherError ? (
                <p className="mt-2 text-xs font-medium text-ink" role="alert">
                  {voucherError}
                </p>
              ) : null}
              {voucherPreview ? (
                <div className="mt-2.5 border border-ink bg-neon/15 p-3 text-xs text-ink">
                  <p className="font-semibold">{translateServer(voucherPreview.message) ?? voucherPreview.message}</p>
                  <p className="mt-1 text-ash">
                    Ưu đãi tạm tính: <span className="font-semibold text-ink">−{formatVnd(voucherPreview.discountAmount)}</span>
                  </p>
                </div>
              ) : null}
            </div>

            {/* Price Breakdown */}
            <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
              <div className="flex items-center justify-between text-ash">
                <span>Tạm tính</span>
                <span className="font-medium text-ink">{cart ? formatVnd(cart.subtotal) : '—'}</span>
              </div>
              {voucherPreview ? (
                <div className="flex items-center justify-between text-ash">
                  <span>Giảm giá voucher</span>
                  <span className="font-medium text-ink">−{formatVnd(voucherPreview.discountAmount)}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between text-ash">
                <span>Phí vận chuyển</span>
                <span className="text-xs">Tính khi xác nhận đơn</span>
              </div>
              <div className="flex items-baseline justify-between border-t border-line pt-3">
                <span className="text-sm font-semibold text-ink">Tổng tạm tính</span>
                <span className="text-lg font-bold text-ink">{cart ? formatVnd(estimatedTotal) : '—'}</span>
              </div>
              <p className="text-[11px] leading-4 text-ash">
                Tổng thanh toán cuối cùng (bao gồm phí vận chuyển) được máy chủ xác nhận khi tạo đơn.
              </p>
            </div>

            {formError ? (
              <p className="mt-4 border border-ink bg-sun/40 px-3 py-2 text-xs font-medium text-ink" role="alert">
                {formError}
              </p>
            ) : null}

            <button
              type="button"
              className={`mt-5 inline-flex min-h-12 w-full items-center justify-center bg-neon px-4 text-sm font-semibold text-ink transition-colors hover:bg-neon/80 disabled:cursor-not-allowed disabled:bg-line disabled:text-ash ${focusRing}`}
              disabled={formLocked || !hasItems || hasUnavailable || !selected || !method || noteTooLong}
              onClick={() => void placeOrder()}
            >
              {phase === 'placing'
                ? 'Đang tạo đơn hàng...'
                : method === 'VNPAY'
                  ? 'Đặt hàng & Thanh toán VNPay'
                  : 'Hoàn tất đặt hàng'}
            </button>

            {!method && hasItems ? (
              <p className="mt-2 text-center text-xs text-ash">
                Vui lòng chọn phương thức thanh toán ở bước 02.
              </p>
            ) : null}
          </aside>
        </div>
      ) : null}

      {phase === 'paying' ? (
        <div className="mt-8 border border-line bg-neutral-50/70 p-6 text-sm text-ink">
          Đơn hàng đã được tạo. Hệ thống đang khởi tạo phiên thanh toán...
        </div>
      ) : null}

      {order && (phase === 'payment' || phase === 'done' || phase === 'paying') ? (
        <OrderResult
          order={order}
          payment={payment}
          paymentError={paymentError}
          busy={phase === 'paying'}
          onRetry={() => void retryPayment()}
        />
      ) : null}

      {phase === 'unknown' ? (
        <div className="mt-8 max-w-2xl border border-ink bg-white p-6" role="status">
          <span className="inline-block bg-sun px-2.5 py-1 text-xs font-semibold text-ink">
            Cần đối chiếu
          </span>
          <h2 className="mt-3 text-lg font-semibold text-ink">Chưa xác định được kết quả đặt hàng</h2>
          <p className="mt-2 text-sm leading-6 text-ash">
            Kết nối bị gián đoạn khi gửi đơn. Hệ thống không tự động gửi lại để tránh tạo đơn trùng lặp.
          </p>
          {unknownNote ? (
            <p className="mt-3 border border-line bg-neutral-50 px-3 py-2 text-sm text-ink">{unknownNote}</p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className={`inline-flex min-h-11 items-center bg-neon px-5 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
              disabled={checkingOrder}
              onClick={() => void reconcile()}
            >
              {checkingOrder ? 'Đang đối chiếu...' : 'Đối chiếu đơn hàng'}
            </button>
            <button
              type="button"
              className={`inline-flex min-h-11 items-center border border-ink px-5 text-sm font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
              onClick={() => void resumeAfterMiss()}
            >
              Quay lại biểu mẫu
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}

async function reloadCart(token: string): Promise<number> {
  const next = await getCart(token)
  return next.items.length
}

function OrderResult({
  order,
  payment,
  paymentError,
  busy,
  onRetry,
}: {
  order: OrderDetail
  payment: PaymentDetail | null
  paymentError: string | null
  busy: boolean
  onRetry: () => void
}) {
  return (
    <div className="mt-8 border border-ink bg-white p-6 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <span className="inline-block bg-neon px-2.5 py-1 text-xs font-semibold text-ink">
            Đặt hàng thành công
          </span>
          <h2 className="mt-3 text-xl font-semibold text-ink md:text-2xl">
            Đơn hàng #{order.orderNumber}
          </h2>
          <p className="mt-1 text-sm text-ash">
            Trạng thái đơn: <span className="font-semibold text-ink">{ORDER_STATUS[order.status] ?? order.status}</span>
          </p>
        </div>
        <Link
          to={`/orders/${encodeURIComponent(order.orderNumber)}`}
          className={`inline-flex min-h-10 items-center border border-ink px-4 text-sm font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
        >
          Xem chi tiết đơn hàng
        </Link>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">Thông tin giao hàng</h3>
            <p className="mt-2 text-sm font-semibold text-ink">
              {order.shippingAddress.recipientName} · {order.shippingAddress.recipientPhone}
            </p>
            <p className="mt-1 text-sm text-ash">
              {formatAddress(order.shippingAddress)}
            </p>
          </div>

          <div className="border-t border-line pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">Chi tiết chi phí</h3>
            <div className="mt-2 space-y-1.5 text-sm">
              <div className="flex justify-between text-ash">
                <span>Tạm tính</span>
                <span className="text-ink">{formatVnd(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-ash">
                <span>Giảm giá</span>
                <span className="text-ink">−{formatVnd(order.discountAmount)}</span>
              </div>
              <div className="flex justify-between text-ash">
                <span>Phí vận chuyển</span>
                <span className="text-ink">{formatVnd(order.shippingFee)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-base font-bold text-ink">
                <span>Tổng thanh toán</span>
                <span>{formatVnd(order.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="border border-line bg-neutral-50/70 p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">Thanh toán</h3>
          {payment ? (
            <div className="mt-3 space-y-2 text-sm">
              <p className="text-ink">
                Phương thức:{' '}
                <span className="font-semibold">{PAYMENT_METHOD_LABEL[payment.method] ?? payment.method}</span>
              </p>
              <p className="text-ink">
                Trạng thái:{' '}
                <span className="font-semibold">{PAYMENT_STATUS[payment.status] ?? payment.status}</span>
              </p>
              <p className="text-ink">
                Số tiền: <span className="font-semibold">{formatVnd(payment.amount)}</span>
              </p>
              <p className="break-all text-xs text-ash">Mã giao dịch: {payment.paymentReference}</p>

              {payment.method === 'VNPAY' && payment.status === 'PENDING' && payment.qrContent ? (
                <a
                  href={payment.qrContent}
                  className={`mt-4 inline-flex min-h-11 w-full items-center justify-center bg-neon px-5 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
                >
                  Thanh toán ngay qua VNPay
                </a>
              ) : null}
            </div>
          ) : (
            <div className="mt-3">
              {paymentError ? (
                <p className="text-sm text-ink" role="alert">
                  {paymentError}
                </p>
              ) : (
                <p className="text-sm text-ash">Chưa có thông tin thanh toán.</p>
              )}
              <button
                type="button"
                className={`mt-4 inline-flex min-h-11 items-center bg-neon px-5 text-sm font-semibold text-ink hover:bg-neon/80 disabled:bg-line ${focusRing}`}
                disabled={busy}
                onClick={onRetry}
              >
                {busy ? 'Đang tạo thanh toán...' : 'Thử lại thanh toán'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

export default CheckoutPage
