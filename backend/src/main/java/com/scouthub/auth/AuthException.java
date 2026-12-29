package com.scouthub.auth;

import org.springframework.http.HttpStatus;

/** Business error of the auth feature; turned into an RFC 7807 problem by {@code ApiExceptionHandler}. */
public class AuthException extends RuntimeException {

    private final HttpStatus status;
    private final String title;

    private AuthException(HttpStatus status, String title, String detail) {
        super(detail);
        this.status = status;
        this.title = title;
    }

    public HttpStatus status() { return status; }
    public String title() { return title; }

    public static AuthException invalidCredentials() {
        return new AuthException(HttpStatus.UNAUTHORIZED, "Identifiants invalides", "E-mail ou mot de passe incorrect.");
    }

    public static AuthException wrongCurrentPassword() {
        return new AuthException(HttpStatus.BAD_REQUEST, "Requête invalide", "Le mot de passe actuel est incorrect.");
    }

    public static AuthException disabled() {
        return new AuthException(HttpStatus.FORBIDDEN, "Compte désactivé",
                "Ce compte est désactivé. Contactez un administrateur.");
    }

    public static AuthException emailTaken() {
        return new AuthException(HttpStatus.CONFLICT, "E-mail déjà utilisé", "Un compte existe déjà avec cette adresse e-mail.");
    }

    /** The web app answers it by asking for the password of the existing account. */
    public static AuthException googleNeedsPassword() {
        return new AuthException(HttpStatus.CONFLICT, "Compte existant",
                "Un compte avec mot de passe existe déjà pour cette adresse. Saisissez ce mot de passe une fois pour y relier Google.");
    }

    public static AuthException googleOtherAccount() {
        return new AuthException(HttpStatus.FORBIDDEN, "Connexion refusée",
                "Cette adresse est déjà reliée à un autre compte Google. Contactez un administrateur.");
    }

    public static AuthException googleTaken() {
        return new AuthException(HttpStatus.CONFLICT, "Compte Google déjà utilisé",
                "Ce compte Google est déjà relié à un autre compte ScoutHub.");
    }

    public static AuthException googleIsTheOnlyWayIn() {
        return new AuthException(HttpStatus.CONFLICT, "Action impossible",
                "Choisissez d'abord un mot de passe, sinon vous ne pourriez plus vous connecter.");
    }

    public static AuthException googleRefused() {
        return new AuthException(HttpStatus.UNAUTHORIZED, "Connexion Google refusée",
                "Google n'a pas confirmé cette connexion. Réessayez.");
    }

    public static AuthException googleOff() {
        return new AuthException(HttpStatus.NOT_FOUND, "Connexion Google désactivée",
                "La connexion avec Google n'est pas activée sur cette plateforme.");
    }

    public static AuthException googleUnavailable() {
        return new AuthException(HttpStatus.SERVICE_UNAVAILABLE, "Google injoignable",
                "Google ne répond pas. Réessayez ou connectez-vous avec votre mot de passe.");
    }

    public static AuthException userNotFound() {
        return new AuthException(HttpStatus.NOT_FOUND, "Ressource introuvable", "Utilisateur introuvable.");
    }

    public static AuthException cannotChangeSelf() {
        return new AuthException(HttpStatus.CONFLICT, "Action impossible",
                "Vous ne pouvez pas modifier votre propre rôle ni désactiver votre propre compte.");
    }
}
