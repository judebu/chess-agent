FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /build
COPY backend/pom.xml backend/pom.xml
COPY lib/chesslib-1.3.7.jar lib/chesslib-1.3.7.jar
RUN mvn -B -ntp -f backend/pom.xml dependency:go-offline
COPY src/pas/chess/core/ src/pas/chess/core/
COPY backend/src/ backend/src/
COPY backend/licenses/ backend/licenses/
RUN mvn -B -ntp -f backend/pom.xml -Dmaven.test.skip=true package

FROM eclipse-temurin:21-jre-jammy
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /build/backend/target/chess-api.jar /app/chess-api.jar
COPY params.model /app/model/params.model
COPY backend/licenses/ /app/licenses/
ENV CHESS_MODEL_PATH=/app/model/params.model
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65"
ENV PORT=8080
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=15s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:${PORT}/api/health" || exit 1
ENTRYPOINT ["java", "-jar", "/app/chess-api.jar"]
