package com.scouthub.common;

import com.scouthub.auth.AuthException;
import com.scouthub.dashboards.DashboardNotFoundException;
import com.scouthub.dashboards.DashboardQueryException;
import com.scouthub.datasets.DatasetAccessDeniedException;
import com.scouthub.datasets.DatasetImportException;
import com.scouthub.copilot.LlmUnavailableException;
import com.scouthub.copilot.ReportAccessDeniedException;
import com.scouthub.copilot.ReportNotFoundException;
import com.scouthub.alerts.AlertNotFoundException;
import com.scouthub.alerts.AlertQueryException;
import com.scouthub.copilot.ReportQueryException;
import com.scouthub.datasets.DatasetNotFoundException;
import com.scouthub.galaxy.GalaxyUnavailableException;
import com.scouthub.observations.ObservationException;
import com.scouthub.players.PlayerNotFoundException;
import com.scouthub.players.PlayerQueryException;
import com.scouthub.reports.ReportUnavailableException;
import com.scouthub.twins.TwinQueryException;
import com.scouthub.twins.TwinUnavailableException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Centralised error handling (CdC §10): every error is returned as an RFC 7807 problem
 * ({@code application/problem+json}) with a message the web and mobile apps can show as is.
 * Other features add their own handlers here.
 */
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(DatasetNotFoundException.class)
    public ProblemDetail notFound(DatasetNotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "Ressource introuvable", e.getMessage());
    }

    @ExceptionHandler(DatasetImportException.class)
    public ProblemDetail badDataset(DatasetImportException e) {
        return problem(HttpStatus.BAD_REQUEST, "Requête invalide", e.getMessage());
    }

    @ExceptionHandler(DatasetAccessDeniedException.class)
    public ProblemDetail forbidden(DatasetAccessDeniedException e) {
        return problem(HttpStatus.FORBIDDEN, "Accès refusé", e.getMessage());
    }

    @ExceptionHandler(DashboardNotFoundException.class)
    public ProblemDetail dashboardNotFound(DashboardNotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "Ressource introuvable", e.getMessage());
    }

    @ExceptionHandler(DashboardQueryException.class)
    public ProblemDetail badDashboardQuery(DashboardQueryException e) {
        return problem(HttpStatus.BAD_REQUEST, "Requête invalide", e.getMessage());
    }

    @ExceptionHandler(PlayerNotFoundException.class)
    public ProblemDetail playerNotFound(PlayerNotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "Ressource introuvable", e.getMessage());
    }

    @ExceptionHandler(PlayerQueryException.class)
    public ProblemDetail badPlayerQuery(PlayerQueryException e) {
        return problem(HttpStatus.BAD_REQUEST, "Requête invalide", e.getMessage());
    }

    @ExceptionHandler(TwinQueryException.class)
    public ProblemDetail badTwinQuery(TwinQueryException e) {
        return problem(HttpStatus.BAD_REQUEST, "Requête invalide", e.getMessage());
    }

    @ExceptionHandler(TwinUnavailableException.class)
    public ProblemDetail twinUnavailable(TwinUnavailableException e) {
        return problem(HttpStatus.UNPROCESSABLE_ENTITY, "Statistical Twin indisponible", e.getMessage());
    }

    @ExceptionHandler(GalaxyUnavailableException.class)
    public ProblemDetail galaxyUnavailable(GalaxyUnavailableException e) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "Galaxy indisponible", e.getMessage());
    }

    @ExceptionHandler(ReportUnavailableException.class)
    public ProblemDetail reportUnavailable(ReportUnavailableException e) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "Rapport indisponible", e.getMessage());
    }

    @ExceptionHandler(LlmUnavailableException.class)
    public ProblemDetail llmUnavailable(LlmUnavailableException e) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "Service indisponible", e.getMessage());
    }

    @ExceptionHandler(AlertNotFoundException.class)
    public ProblemDetail alertNotFound(AlertNotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "Ressource introuvable", e.getMessage());
    }

    @ExceptionHandler(AlertQueryException.class)
    public ProblemDetail badAlertQuery(AlertQueryException e) {
        return problem(HttpStatus.BAD_REQUEST, "Requête invalide", e.getMessage());
    }

    @ExceptionHandler(ObservationException.class)
    public ProblemDetail observation(ObservationException e) {
        return problem(e.status(), e.status() == HttpStatus.NOT_FOUND ? "Ressource introuvable" : "Requête invalide", e.getMessage());
    }

    @ExceptionHandler(ReportNotFoundException.class)
    public ProblemDetail reportNotFound(ReportNotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "Ressource introuvable", e.getMessage());
    }

    @ExceptionHandler(ReportAccessDeniedException.class)
    public ProblemDetail reportForbidden(ReportAccessDeniedException e) {
        return problem(HttpStatus.FORBIDDEN, "Accès refusé", e.getMessage());
    }

    @ExceptionHandler(ReportQueryException.class)
    public ProblemDetail badReportQuery(ReportQueryException e) {
        return problem(HttpStatus.BAD_REQUEST, "Requête invalide", e.getMessage());
    }

    @ExceptionHandler(AuthException.class)
    public ProblemDetail auth(AuthException e) {
        return problem(e.status(), e.title(), e.getMessage());
    }

    /** Bean Validation errors on a request body: one message per invalid field in {@code errors}. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail invalidBody(MethodArgumentNotValidException e) {
        Map<String, String> errors = new LinkedHashMap<>();
        e.getBindingResult().getFieldErrors().forEach(f -> errors.putIfAbsent(f.getField(), f.getDefaultMessage()));
        ProblemDetail problem = problem(HttpStatus.BAD_REQUEST, "Requête invalide",
                errors.isEmpty() ? "Certains champs sont invalides." : String.join(" ", errors.values()));
        problem.setProperty("errors", errors);
        return problem;
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ProblemDetail badArgument(IllegalArgumentException e) {
        return problem(HttpStatus.BAD_REQUEST, "Requête invalide", e.getMessage());
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ProblemDetail unreadableBody(HttpMessageNotReadableException e) {
        return problem(HttpStatus.BAD_REQUEST, "Requête invalide", "Le corps de la requête n'est pas un JSON valide.");
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ProblemDetail badParameter(MethodArgumentTypeMismatchException e) {
        return problem(HttpStatus.BAD_REQUEST, "Paramètre invalide",
                "Valeur invalide pour le paramètre « " + e.getName() + " ».");
    }

    @ExceptionHandler({MissingServletRequestParameterException.class, MissingServletRequestPartException.class})
    public ProblemDetail missingParameter(Exception e) {
        return problem(HttpStatus.BAD_REQUEST, "Paramètre manquant", e.getMessage());
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ProblemDetail tooLarge(MaxUploadSizeExceededException e) {
        return problem(HttpStatus.PAYLOAD_TOO_LARGE, "Fichier trop volumineux",
                "Le fichier dépasse la taille maximale autorisée.");
    }

    private static ProblemDetail problem(HttpStatus status, String title, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        return problem;
    }
}
