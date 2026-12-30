# Stage 1: build the pages.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS frontend
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Stage 2: build the application, with the pages inside. The tests run in CI, not here.
FROM eclipse-temurin:21-jdk-alpine@sha256:c07bb82e004a166b5d3d63b84ad70e2e822f228505e2e0c0b8dfdc2890d22f13 AS backend
WORKDIR /src
COPY backend/ ./
COPY --from=frontend /src/dist src/main/resources/static
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp package -DskipTests
RUN java -Djarmode=tools -jar target/app.jar extract --layers --destination extracted

# Stage 3: only what is needed to run. No compiler, no Node.js, no source code.
FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
# The libraries change rarely, so they get their own layers and are not sent again with every release.
COPY --from=backend /src/extracted/dependencies/ ./
COPY --from=backend /src/extracted/spring-boot-loader/ ./
COPY --from=backend /src/extracted/snapshot-dependencies/ ./
COPY --from=backend /src/extracted/application/ ./
USER app
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=8s --start-period=120s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/actuator/health
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
