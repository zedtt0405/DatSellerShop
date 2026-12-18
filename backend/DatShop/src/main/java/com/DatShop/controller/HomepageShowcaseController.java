package com.DatShop.controller;

import com.DatShop.dto.showcase.ShowcaseDtos.ShowcaseResponse;
import com.DatShop.service.HomepageShowcaseService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Homepage")
@RestController
@RequestMapping("/api/homepage")
public class HomepageShowcaseController {

    private final HomepageShowcaseService showcaseService;

    public HomepageShowcaseController(HomepageShowcaseService showcaseService) {
        this.showcaseService = showcaseService;
    }

    @Operation(summary = "Gallery and New Arrivals products picked by ADMIN", description = "Public")
    @GetMapping("/showcase")
    public ShowcaseResponse showcase() {
        return showcaseService.publicShowcase();
    }
}
