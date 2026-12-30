# ── Build stage ──────────────────────────────────────────────────────
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

# Copy the wrapper and build files first so dependency downloads are cached
COPY gradlew settings.gradle build.gradle ./
COPY gradle ./gradle
RUN chmod +x gradlew && ./gradlew dependencies --no-daemon -q > /dev/null || true

COPY src ./src
RUN ./gradlew bootJar --no-daemon -x test

# ── Runtime stage ────────────────────────────────────────────────────
FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
# Security updates published after the base image was built
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*
# LaTeX toolchain for the player report (GET /reports/players/{id}/pdf)
RUN apt-get update && apt-get install -y --no-install-recommends \
      texlive-latex-base texlive-latex-recommended texlive-fonts-recommended texlive-lang-french curl \
    && rm -rf /var/lib/apt/lists/*
RUN groupadd -r scouthub && useradd -r -g scouthub scouthub
COPY --from=build /app/build/libs/*.jar app.jar
USER scouthub
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD curl -fsS http://localhost:8080/api/actuator/health || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
