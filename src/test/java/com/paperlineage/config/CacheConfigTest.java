package com.paperlineage.config;

import org.junit.jupiter.api.Test;
import org.springframework.cache.CacheManager;

import static org.assertj.core.api.Assertions.assertThat;

class CacheConfigTest {

    @Test
    void exposesAllCachesUsedByServices() {
        CacheManager cacheManager = new CacheConfig().cacheManager();

        assertThat(cacheManager.getCache("ingestion")).isNotNull();
        assertThat(cacheManager.getCache("runGuide")).isNotNull();
    }
}
