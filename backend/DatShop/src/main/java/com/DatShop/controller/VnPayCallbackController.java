package com.DatShop.controller;

import com.DatShop.service.VnPayService;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments")
public class VnPayCallbackController {

    private final VnPayService vnPayService;

    public VnPayCallbackController(VnPayService vnPayService) {
        this.vnPayService = vnPayService;
    }

    @GetMapping("/vnpay-return")
    public VnPayService.VnPayReturnResult handleReturn(@RequestParam Map<String, String> params) {
        return vnPayService.processReturn(params);
    }
}
