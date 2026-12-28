package com.scouthub.support;

import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.boot.testcontainers.context.ImportTestcontainers;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Repository test on a real PostgreSQL: JDBC slice (DataSource, JdbcTemplate, Flyway, a
 * transaction rolled back after each test), database from {@link PostgresContainer}.
 * Disabled when Docker is not running, so {@code gradlew build} still passes on a laptop
 * without Docker; GitHub Actions runners have Docker, so CI always runs them.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Documented
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ImportTestcontainers(PostgresContainer.class)
@Testcontainers(disabledWithoutDocker = true)
public @interface PostgresRepositoryTest {
}
