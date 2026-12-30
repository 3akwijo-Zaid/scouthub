package com.scouthub.auth;

import com.scouthub.auth.GoogleTokenVerifier.GoogleProfile;
import com.scouthub.auth.dto.AuthDtos.AuthResponse;
import com.scouthub.auth.dto.AuthDtos.ChangePasswordRequest;
import com.scouthub.auth.dto.AuthDtos.LoginRequest;
import com.scouthub.auth.dto.AuthDtos.RegisterRequest;
import com.scouthub.auth.dto.AuthDtos.UpdateProfileRequest;
import com.scouthub.auth.dto.AuthDtos.UpdateUserRequest;
import com.scouthub.auth.dto.AuthDtos.UserResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Registration, login (password or Google), own profile, and user administration. */
@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final Clock clock;
    /** Hash checked when the email is unknown, so a login takes the same time whether the account exists or not. */
    private final String dummyHash;

    @Autowired
    public AuthService(UserRepository users, PasswordEncoder encoder, JwtService jwt) {
        this(users, encoder, jwt, Clock.systemUTC());
    }

    AuthService(UserRepository users, PasswordEncoder encoder, JwtService jwt, Clock clock) {
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
        this.clock = clock;
        this.dummyHash = encoder.encode("timing-equaliser");
    }

    /** Self-registration always creates a SCOUT; other roles are granted by an administrator. */
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = normalise(request.email());
        if (users.existsByEmail(email)) {
            throw AuthException.emailTaken();
        }
        User user = new User(email, encoder.encode(request.password()), blankToNull(request.fullName()), Role.DEFAULT);
        user.setLastLoginAt(now());
        try {
            user = users.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw AuthException.emailTaken(); // two registrations raced on the same email
        }
        return tokenFor(user);
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        User user = users.findByEmail(normalise(request.email())).orElse(null);
        if (user == null || user.getPasswordHash() == null) { // unknown, or opened with Google
            encoder.matches(request.password(), dummyHash);
            throw AuthException.invalidCredentials();
        }
        if (!encoder.matches(request.password(), user.getPasswordHash())) {
            throw AuthException.invalidCredentials();
        }
        if (!user.isEnabled()) {
            throw AuthException.disabled();
        }
        user.setLastLoginAt(now());
        return tokenFor(user);
    }

    /**
     * Login with an account Google has confirmed; the first time, it creates a SCOUT.
     * An existing account with the same email is linked only with its password: sign-up does not check
     * who owns an email, so the account could have been opened by somebody else.
     */
    @Transactional
    public AuthResponse loginWithGoogle(GoogleProfile google, String password) {
        User user = users.findByGoogleSub(google.subject()).orElse(null);
        if (user == null) {
            String email = normalise(google.email());
            user = users.findByEmail(email).orElse(null);
            if (user == null) {
                return tokenFor(createFromGoogle(email, google));
            }
            if (user.getGoogleSub() != null) {
                throw AuthException.googleOtherAccount();
            }
            if (password == null || password.isBlank()) {
                throw AuthException.googleNeedsPassword();
            }
            if (!encoder.matches(password, user.getPasswordHash())) {
                throw AuthException.invalidCredentials();
            }
        }
        if (!user.isEnabled()) {
            throw AuthException.disabled();
        }
        user.setGoogleSub(google.subject());
        user.setLastLoginAt(now());
        return tokenFor(user);
    }

    private User createFromGoogle(String email, GoogleProfile google) {
        String name = blankToNull(google.name());
        User user = User.fromGoogle(email, google.subject(), name == null || name.length() <= 150 ? name : name.substring(0, 150));
        user.setLastLoginAt(now());
        try {
            return users.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw AuthException.emailTaken(); // two sign-ups raced on the same email
        }
    }

    @Transactional(readOnly = true)
    public UserResponse me(String email) {
        return UserResponse.of(find(email));
    }

    @Transactional
    public UserResponse updateProfile(String email, UpdateProfileRequest request) {
        User user = find(email);
        user.setFullName(blankToNull(request.fullName()));
        return UserResponse.of(user);
    }

    @Transactional
    public void changePassword(String email, ChangePasswordRequest request) {
        User user = find(email);
        // an account opened with Google has no password yet: this chooses the first one
        if (user.getPasswordHash() != null && (request.currentPassword() == null
                || !encoder.matches(request.currentPassword(), user.getPasswordHash()))) {
            throw AuthException.wrongCurrentPassword();
        }
        user.setPasswordHash(encoder.encode(request.newPassword()));
    }

    /** Adds Google to the account of the logged-in user. The two emails may differ. */
    @Transactional
    public UserResponse linkGoogle(String email, GoogleProfile google) {
        User user = find(email);
        User owner = users.findByGoogleSub(google.subject()).orElse(null);
        if (owner != null && !owner.getEmail().equalsIgnoreCase(user.getEmail())) {
            throw AuthException.googleTaken();
        }
        user.setGoogleSub(google.subject());
        try {
            return UserResponse.of(users.saveAndFlush(user));
        } catch (DataIntegrityViolationException e) {
            throw AuthException.googleTaken(); // linked to two accounts at the same moment
        }
    }

    @Transactional
    public UserResponse unlinkGoogle(String email) {
        User user = find(email);
        if (user.getPasswordHash() == null) {
            throw AuthException.googleIsTheOnlyWayIn();
        }
        user.setGoogleSub(null);
        return UserResponse.of(user);
    }

    // ── administration ────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<UserResponse> listUsers(String query, Role role) {
        String text = query == null ? "" : query.trim();
        return users.search(text, role).stream().map(UserResponse::of).toList();
    }

    @Transactional
    public UserResponse updateUser(UUID id, UpdateUserRequest request, String actingEmail) {
        User user = users.findById(id).orElseThrow(AuthException::userNotFound);
        boolean changesRole = request.role() != null && request.role() != user.getRole();
        boolean disables = Boolean.FALSE.equals(request.enabled()) && user.isEnabled();
        if ((changesRole || disables) && user.getEmail().equalsIgnoreCase(actingEmail)) {
            // keeps at least the acting administrator able to log in and manage roles
            throw AuthException.cannotChangeSelf();
        }
        if (request.role() != null) {
            user.setRole(request.role());
        }
        if (request.enabled() != null) {
            user.setEnabled(request.enabled());
        }
        return UserResponse.of(user);
    }

    // ── helpers ───────────────────────────────────────────────────────

    private User find(String email) {
        return users.findByEmail(email).orElseThrow(AuthException::userNotFound);
    }

    private AuthResponse tokenFor(User user) {
        JwtService.IssuedToken token = jwt.issue(user);
        return new AuthResponse(token.token(), token.expiresAt(), UserResponse.of(user));
    }

    private OffsetDateTime now() {
        return OffsetDateTime.now(clock);
    }

    static String normalise(String email) {
        return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
