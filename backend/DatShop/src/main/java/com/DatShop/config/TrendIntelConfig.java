package com.DatShop.config;

import com.DatShop.service.trend.FashionHashtagCatalog;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableScheduling
public class TrendIntelConfig {

    @Bean
    public FashionHashtagCatalog fashionHashtagCatalog() {
        return FashionHashtagCatalog.load();
    }
}
