package com.demirkaan.quality;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.demirkaan.quality.support.IntegrationTest;
import io.swagger.v3.oas.models.media.Schema;
import java.lang.reflect.RecordComponent;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.beans.factory.annotation.AnnotatedBeanDefinition;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.context.annotation.Import;
import org.springframework.core.type.filter.AssignableTypeFilter;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** Keeps docs/openapi.json equal to the code. The types of the pages are generated from that file. */
@IntegrationTest
@Import(OpenApiIT.Contract.class)
class OpenApiIT {

    static final Path FILE = Path.of("../docs/openapi.json");

    @Autowired
    WebApplicationContext context;

    @Test
    void theContractIsUpToDate() throws Exception {
        String json = MockMvcBuilders.webAppContextSetup(context)
                .build()
                .perform(get("/v3/api-docs"))
                .andReturn()
                .getResponse()
                .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        JsonMapper mapper =
                JsonMapper.builder().enable(SerializationFeature.INDENT_OUTPUT).build();
        ObjectNode contract = (ObjectNode) mapper.readTree(json);
        contract.remove("servers");
        ((ObjectNode) contract.get("info"))
                .put("title", "Smart Quality Management")
                .put("version", "1");
        String actual = mapper.writeValueAsString(sorted(contract, mapper)).replace("\r\n", "\n") + "\n";
        if (Boolean.parseBoolean(System.getenv("UPDATE_CONTRACT"))) {
            Files.writeString(FILE, actual);
        }
        assertThat(Files.exists(FILE) ? Files.readString(FILE) : "")
                .as("docs/openapi.json is out of date. Run the tests with UPDATE_CONTRACT=true, "
                        + "then \"npm run api\" in frontend")
                .isEqualTo(actual);
    }

    /** The order of Java methods is not fixed, so the file would otherwise change without a reason. */
    private static JsonNode sorted(JsonNode node, JsonMapper mapper) {
        if (node instanceof ObjectNode object) {
            ObjectNode result = mapper.createObjectNode();
            object.propertyStream()
                    .sorted(Comparator.comparing(Map.Entry::getKey))
                    .forEach(e -> result.set(e.getKey(), sorted(e.getValue(), mapper)));
            return result;
        }
        if (node instanceof ArrayNode array) {
            ArrayNode result = mapper.createArrayNode();
            array.forEach(element -> result.add(sorted(element, mapper)));
            return result;
        }
        return node;
    }

    /** What is not marked with @Nullable in Java is always there, and the contract says so. */
    @TestConfiguration(proxyBeanMethods = false)
    static class Contract {

        @Bean
        OpenApiCustomizer nullability() throws ClassNotFoundException {
            Map<String, Set<String>> nullable = nullableFields();
            return api -> api.getComponents()
                    .getSchemas()
                    .forEach((name, schema) -> describe(schema, nullable.getOrDefault(name, Set.of())));
        }

        /** The records of the application by name, with their @Nullable fields. */
        private static Map<String, Set<String>> nullableFields() throws ClassNotFoundException {
            var scanner = new ClassPathScanningCandidateComponentProvider(false) {
                @Override
                protected boolean isCandidateComponent(AnnotatedBeanDefinition definition) {
                    return true;
                }
            };
            scanner.addIncludeFilter(new AssignableTypeFilter(Record.class));
            Map<String, Set<String>> result = new HashMap<>();
            for (var candidate : scanner.findCandidateComponents("com.demirkaan.quality")) {
                Class<?> type = Class.forName(candidate.getBeanClassName());
                Set<String> fields = Stream.of(type.getRecordComponents())
                        .filter(field -> field.getAnnotatedType().isAnnotationPresent(Nullable.class))
                        .map(RecordComponent::getName)
                        .collect(Collectors.toSet());
                result.put(type.getSimpleName(), fields);
            }
            return result;
        }

        @SuppressWarnings({"rawtypes", "unchecked"})
        private static void describe(Schema schema, Set<String> nullable) {
            Map<String, Schema> properties = schema.getProperties();
            if (properties == null) {
                return;
            }
            schema.setRequired(new ArrayList<>(properties.keySet()));
            for (String name : nullable) {
                Schema property = properties.get(name);
                if (property.get$ref() != null) {
                    properties.put(name, new Schema().anyOf(List.of(property, new Schema().types(Set.of("null")))));
                } else {
                    Set<String> types = new LinkedHashSet<>(property.getTypes());
                    types.add("null");
                    property.setTypes(types);
                }
            }
        }
    }
}
