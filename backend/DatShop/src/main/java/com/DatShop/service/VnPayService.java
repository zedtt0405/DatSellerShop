package com.DatShop.service;

import com.DatShop.model.Order;
import com.DatShop.model.OrderStatus;
import com.DatShop.model.Payment;
import com.DatShop.model.PaymentMethod;
import com.DatShop.model.PaymentStatus;
import com.DatShop.repository.PaymentRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.TreeMap;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VnPayService {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter VNP_TIME_FMT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private final PaymentRepository paymentRepository;

    @Value("${app.vnpay.tmn-code:}")
    private String tmnCode;

    @Value("${app.vnpay.hash-secret:}")
    private String hashSecret;

    @Value("${app.vnpay.pay-url:https://sandbox.vnpayment.vn/paymentv2/vpcpay.html}")
    private String payUrl;

    @Value("${app.vnpay.return-url:http://localhost:5173/payment/vnpay-return}")
    private String returnUrl;

    public VnPayService(PaymentRepository paymentRepository) {
        this.paymentRepository = paymentRepository;
    }

    public boolean isConfigured() {
        return !tmnCode.isBlank() && !hashSecret.isBlank();
    }

    public String createPaymentUrl(String orderNumber, String paymentReference, BigDecimal amount, String clientIp) {
        if (!isConfigured()) {
            throw new IllegalStateException("VNPay chưa được cấu hình trên máy chủ.");
        }

        long vnpAmount = amount.multiply(BigDecimal.valueOf(100)).longValue();
        Instant now = Instant.now();
        String createDate = VNP_TIME_FMT.format(now.atZone(VN_ZONE));
        String expireDate = VNP_TIME_FMT.format(now.plusSeconds(15 * 60).atZone(VN_ZONE));

        Map<String, String> params = new TreeMap<>();
        params.put("vnp_Version", "2.1.0");
        params.put("vnp_Command", "pay");
        params.put("vnp_TmnCode", tmnCode.trim());
        params.put("vnp_Amount", String.valueOf(vnpAmount));
        params.put("vnp_CurrCode", "VND");
        params.put("vnp_TxnRef", paymentReference);
        params.put("vnp_OrderInfo", "Thanh toan don hang " + orderNumber);
        params.put("vnp_OrderType", "other");
        params.put("vnp_Locale", "vn");
        params.put("vnp_ReturnUrl", returnUrl.trim());
        params.put("vnp_IpAddr", clientIp == null || clientIp.isBlank() ? "127.0.0.1" : clientIp);
        params.put("vnp_CreateDate", createDate);
        params.put("vnp_ExpireDate", expireDate);

        String query = buildQuery(params);
        String secureHash = hmacSha512(hashSecret.trim(), query);
        return payUrl.trim() + "?" + query + "&vnp_SecureHash=" + secureHash;
    }

    @Transactional
    public VnPayReturnResult processReturn(Map<String, String> allParams) {
        if (!isConfigured()) {
            return new VnPayReturnResult(false, null, null, "FAILED", "99", null, 0L, "VNPay chưa được cấu hình.");
        }

        String receivedHash = allParams.get("vnp_SecureHash");
        Map<String, String> sorted = new TreeMap<>();
        for (Map.Entry<String, String> entry : allParams.entrySet()) {
            String key = entry.getKey();
            String value = entry.getValue();
            if (key == null || value == null || value.isEmpty()) {
                continue;
            }
            if ("vnp_SecureHash".equals(key) || "vnp_SecureHashType".equals(key)) {
                continue;
            }
            sorted.put(key, value);
        }

        String signData = buildQuery(sorted);
        String expectedHash = hmacSha512(hashSecret.trim(), signData);
        if (receivedHash == null || !expectedHash.equalsIgnoreCase(receivedHash)) {
            return new VnPayReturnResult(
                    false,
                    null,
                    sorted.get("vnp_TxnRef"),
                    "FAILED",
                    "97",
                    sorted.get("vnp_TransactionNo"),
                    0L,
                    "Chữ ký xác thực VNPay không hợp lệ.");
        }

        String txnRef = sorted.get("vnp_TxnRef");
        String responseCode = sorted.getOrDefault("vnp_ResponseCode", "99");
        String transactionStatus = sorted.getOrDefault("vnp_TransactionStatus", "99");
        String transactionNo = sorted.get("vnp_TransactionNo");
        long amountVnd = parseLong(sorted.get("vnp_Amount")) / 100L;

        Payment payment = txnRef == null ? null : paymentRepository.findByPaymentReference(txnRef).orElse(null);
        if (payment == null || payment.getMethod() != PaymentMethod.VNPAY) {
            return new VnPayReturnResult(
                    false,
                    null,
                    txnRef,
                    "FAILED",
                    responseCode,
                    transactionNo,
                    amountVnd,
                    "Không tìm thấy giao dịch VNPay tương ứng.");
        }

        String orderNumber = payment.getOrder().getOrderNumber();
        boolean paidOk = "00".equals(responseCode) && "00".equals(transactionStatus);

        if (paidOk) {
            if (payment.getStatus() != PaymentStatus.PAID) {
                payment.setStatus(PaymentStatus.PAID);
                payment.setPaidAt(Instant.now());
                payment.setProviderReference(transactionNo);
                payment.setFailureReason(null);
            }
            Order order = payment.getOrder();
            if (order.getStatus() == OrderStatus.PENDING) {
                order.setStatus(OrderStatus.CONFIRMED);
            }
            return new VnPayReturnResult(
                    true,
                    orderNumber,
                    txnRef,
                    payment.getStatus().name(),
                    responseCode,
                    transactionNo,
                    amountVnd,
                    "Thanh toán VNPay thành công.");
        }

        if (payment.getStatus() == PaymentStatus.PENDING) {
            payment.setStatus(PaymentStatus.FAILED);
            payment.setProviderReference(transactionNo);
            payment.setFailureReason("VNPay responseCode=" + responseCode);
        }
        return new VnPayReturnResult(
                false,
                orderNumber,
                txnRef,
                payment.getStatus().name(),
                responseCode,
                transactionNo,
                amountVnd,
                "Thanh toán VNPay không thành công hoặc đã bị hủy (mã " + responseCode + ").");
    }

    public static String resolveClientIp(HttpServletRequest request) {
        if (request == null) {
            return "127.0.0.1";
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String ip = request.getRemoteAddr();
        if ("0:0:0:0:0:0:0:1".equals(ip) || "::1".equals(ip)) {
            return "127.0.0.1";
        }
        return ip;
    }

    private static String buildQuery(Map<String, String> params) {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> entry : params.entrySet()) {
            if (entry.getValue() == null || entry.getValue().isEmpty()) {
                continue;
            }
            if (!sb.isEmpty()) {
                sb.append('&');
            }
            sb.append(URLEncoder.encode(entry.getKey(), StandardCharsets.US_ASCII));
            sb.append('=');
            sb.append(URLEncoder.encode(entry.getValue(), StandardCharsets.US_ASCII));
        }
        return sb.toString();
    }

    private static String hmacSha512(String key, String data) {
        try {
            Mac hmac512 = Mac.getInstance("HmacSHA512");
            SecretKeySpec secretKey = new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA512");
            hmac512.init(secretKey);
            byte[] result = hmac512.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(result.length * 2);
            for (byte b : result) {
                sb.append(String.format("%02x", b & 0xff));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("Cannot compute HMAC-SHA512", ex);
        }
    }

    private static long parseLong(String value) {
        try {
            return value == null ? 0L : Long.parseLong(value);
        } catch (NumberFormatException ex) {
            return 0L;
        }
    }

    public record VnPayReturnResult(
            boolean success,
            String orderNumber,
            String paymentReference,
            String status,
            String responseCode,
            String transactionNo,
            long amount,
            String message) {
    }
}
