package com.paperlineage.api;

import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.GetMapping;

import java.lang.reflect.Method;

import static org.assertj.core.api.Assertions.assertThat;

class HealthControllerTest {

    @Test
    void servesCanonicalAndLegacyHealthRoutes() throws NoSuchMethodException {
        Method health = HealthController.class.getMethod("health");
        GetMapping mapping = health.getAnnotation(GetMapping.class);

        assertThat(mapping.value()).containsExactlyInAnyOrder("/api/health", "/health");
        assertThat(new HealthController().health().data()).containsEntry("status", "ok");
    }
}
