package com.DatShop.controller.admin;

import com.DatShop.dto.showcase.ShowcaseDtos.AdminShowcaseItem;
import com.DatShop.dto.showcase.ShowcaseDtos.AdminShowcaseResponse;
import com.DatShop.dto.showcase.ShowcaseDtos.ShowcaseUpdateRequest;
import com.DatShop.model.ShowcaseSection;
import com.DatShop.service.HomepageShowcaseService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Admin Homepage")
@RestController
@RequestMapping("/api/admin/homepage/showcase")
@PreAuthorize("hasRole('ADMIN')")
public class AdminHomepageShowcaseController {

    private final HomepageShowcaseService showcaseService;

    public AdminHomepageShowcaseController(HomepageShowcaseService showcaseService) {
        this.showcaseService = showcaseService;
    }

    @Operation(summary = "Saved Gallery and New Arrivals picks, including hidden products", description = "Roles: ADMIN")
    @GetMapping
    public AdminShowcaseResponse showcase() {
        return showcaseService.adminShowcase();
    }

    @Operation(summary = "Replace one area's ordered product list (GALLERY | NEW_ARRIVALS)", description = "Roles: ADMIN")
    @PutMapping("/{section}")
    public List<AdminShowcaseItem> replace(@PathVariable ShowcaseSection section,
                                           @Valid @RequestBody ShowcaseUpdateRequest request) {
        return showcaseService.replace(section, request);
    }
}
