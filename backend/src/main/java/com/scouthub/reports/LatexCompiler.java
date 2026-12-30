package com.scouthub.reports;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Downloads the report's images beside the source, then runs pdflatex twice so references
 * settle, in a private temporary directory. Any failure becomes a readable
 * {@link ReportUnavailableException}; a missing image is simply skipped so the report still
 * prints with its placeholder.
 */
@Component
public class LatexCompiler {

    private static final long MAX_IMAGE_BYTES = 8 * 1024 * 1024;

    private final String pdflatex;
    private final long timeoutSeconds;
    private final HttpClient http;

    public LatexCompiler(@Value("${scouthub.reports.pdflatex:pdflatex}") String pdflatex,
                         @Value("${scouthub.reports.compile-timeout-seconds:120}") long timeoutSeconds) {
        this.pdflatex = pdflatex;
        this.timeoutSeconds = timeoutSeconds;
        this.http = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL)
                .connectTimeout(Duration.ofSeconds(5)).build();
    }

    public byte[] compile(String tex, Map<String, String> images) {
        Path dir;
        try {
            dir = Files.createTempDirectory("scouthub-report-");
        } catch (IOException e) {
            throw new ReportUnavailableException("Le répertoire de compilation du rapport n’a pas pu être créé.", e);
        }
        try {
            images.forEach((name, url) -> download(dir, name, url));
            Files.writeString(dir.resolve("rapport.tex"), tex, StandardCharsets.UTF_8);
            for (int pass = 0; pass < 2; pass++) {
                run(dir);
            }
            Path pdf = dir.resolve("rapport.pdf");
            if (!Files.isRegularFile(pdf)) {
                throw new ReportUnavailableException("pdflatex n’a pas produit de fichier PDF.");
            }
            return Files.readAllBytes(pdf);
        } catch (IOException e) {
            throw new ReportUnavailableException("La compilation LaTeX du rapport a échoué : " + logTail(dir), e);
        } finally {
            deleteQuietly(dir);
        }
    }

    /** Best effort: a failed download leaves the template's placeholder in place. */
    private void download(Path dir, String name, String url) {
        try {
            HttpResponse<byte[]> answer = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(8)).GET().build(),
                    HttpResponse.BodyHandlers.ofByteArray());
            String type = answer.headers().firstValue("Content-Type").orElse("");
            if (answer.statusCode() != 200 || !type.startsWith("image/") || answer.body().length > MAX_IMAGE_BYTES) {
                return;
            }
            Files.write(dir.resolve(name + ".png"), answer.body());
        } catch (IOException | InterruptedException | IllegalArgumentException ignored) {
            // the report still compiles without this picture
        }
    }

    private void run(Path dir) {
        Process process;
        try {
            process = new ProcessBuilder(pdflatex, "-interaction=nonstopmode", "-halt-on-error", "rapport.tex")
                    .directory(dir.toFile())
                    .redirectErrorStream(true)
                    .start();
        } catch (IOException e) {
            throw new ReportUnavailableException("pdflatex est introuvable : installez LaTeX dans l’image backend ("
                    + pdflatex + ").", e);
        }
        try {
            if (!process.waitFor(timeoutSeconds, TimeUnit.SECONDS)) {
                process.destroyForcibly();
                throw new ReportUnavailableException("La compilation LaTeX du rapport a dépassé " + timeoutSeconds + " s.");
            }
        } catch (InterruptedException e) {
            process.destroyForcibly();
            Thread.currentThread().interrupt();
            throw new ReportUnavailableException("La compilation LaTeX du rapport a été interrompue.", e);
        }
        if (process.exitValue() != 0) {
            throw new ReportUnavailableException("La compilation LaTeX du rapport a échoué : " + logTail(dir));
        }
    }

    private static String logTail(Path dir) {
        try {
            String log = Files.readString(dir.resolve("rapport.log"), StandardCharsets.UTF_8);
            String tail = log.length() > 1600 ? log.substring(log.length() - 1600) : log;
            return tail.replaceAll("\\s+", " ").trim();
        } catch (IOException missing) {
            return "journal pdflatex indisponible";
        }
    }

    private static void deleteQuietly(Path dir) {
        try (var walk = Files.walk(dir)) {
            walk.sorted((a, b) -> b.getNameCount() - a.getNameCount()).forEach(p -> {
                try {
                    Files.deleteIfExists(p);
                } catch (IOException ignored) {
                    // best effort: the directory lives under /tmp
                }
            });
        } catch (IOException ignored) {
            // best effort
        }
    }
}
