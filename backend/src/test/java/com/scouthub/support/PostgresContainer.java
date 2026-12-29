package com.scouthub.support;

import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.utility.DockerImageName;

/**
 * The PostgreSQL used by the repository integration tests: same image as docker-compose
 * (PostgreSQL 16 with pgvector, needed by the RAG migration), started once per test run.
 * {@code @ServiceConnection} points the test DataSource at it; Flyway then applies every
 * migration, so the tests run against the real schema.
 */
public interface PostgresContainer {

    @Container
    @ServiceConnection
    PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres"));
}
