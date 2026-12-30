package com.scouthub.observations;

import com.scouthub.observations.dto.ObservationDtos.CreateObservation;
import com.scouthub.observations.dto.ObservationRequestDtos.CreateObservationRequest;
import com.scouthub.observations.dto.ObservationRequestDtos.ObservationRequest;
import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@PostgresRepositoryTest
class ObservationRequestIT {

    private static final String RECRUITER = "recruteur@club.ma";
    private static final String SCOUT = "scout@club.ma";

    @Autowired
    private JdbcTemplate jdbc;

    private ObservationRequestService requests;
    private ObservationService observations;
    private UUID scout;

    @BeforeEach
    void seed() {
        var named = new NamedParameterJdbcTemplate(jdbc);
        var observationRepository = new ObservationRepository(named);
        var requestRepository = new ObservationRequestRepository(named);
        requests = new ObservationRequestService(requestRepository, observationRepository);
        observations = new ObservationService(observationRepository, requestRepository);
        jdbc.update("""
                insert into users (email, password_hash, full_name, role) values
                ('recruteur@club.ma', 'x', 'Rim', 'RECRUITER'), ('scout@club.ma', 'x', 'Sami', 'SCOUT'), ('autre@club.ma', 'x', null, 'SCOUT')
                """);
        scout = observationRepository.userId(SCOUT).orElseThrow();
        club(jdbc, 10, "Club A", "FR1", "France");
        player(jdbc, 1, "Joueur", "Attack", 10, "FR1", 18, 1_000_000L, 500, 1.0, null);
        player(jdbc, 2, "Autre joueur", "Attack", 10, "FR1", 20, 1_000_000L, 500, 1.0, null);
    }

    private ObservationRequest ask(long player, LocalDate due) {
        return requests.create(new CreateObservationRequest(player, scout, " Match ", due, "Son pied gauche ?"), RECRUITER);
    }

    private void observe(long player, OffsetDateTime seenAt) {
        observations.create(new CreateObservation(UUID.randomUUID(), player, "Joueur", null, seenAt, 4, null, null, null, null,
                Verdict.SIGN, "Oui, des deux pieds", null, null, null, null, null), SCOUT);
    }

    @Test
    void theObservationOfTheScoutAnswersTheRequest() {
        ObservationRequest asked = ask(1, LocalDate.now().plusDays(3));
        assertEquals("Match", asked.matchLabel());
        assertEquals("Rim", asked.requester());
        assertFalse(asked.received());

        observe(2, OffsetDateTime.now());                 // another player
        observe(1, OffsetDateTime.now().minusDays(1));    // written before anybody asked
        assertEquals(RequestStatus.OPEN, requests.list(RECRUITER, 1L).get(0).status());

        observe(1, OffsetDateTime.now());
        ObservationRequest answered = requests.list(RECRUITER, null).get(0);
        assertEquals(RequestStatus.DONE, answered.status());
        assertEquals(Verdict.SIGN, answered.verdict());
        assertEquals("Oui, des deux pieds", answered.note());
        assertThrows(ObservationException.class, () -> requests.delete(answered.id(), RECRUITER));

        ask(1, null); // the first one is closed: he can be sent again
        assertEquals(2, requests.list(SCOUT, 1L).size());
    }

    @Test
    void askedOnceAtATimeAndReadOnlyByTheTwoOfThem() {
        ObservationRequest later = ask(1, LocalDate.now().plusDays(9));
        ObservationRequest sooner = ask(2, LocalDate.now().plusDays(2));
        assertThrows(ObservationException.class, () -> ask(1, null));
        assertThrows(ObservationException.class, () -> requests.create(
                new CreateObservationRequest(1L, scout, null, LocalDate.now().minusDays(1), null), RECRUITER));

        var received = requests.list(SCOUT, null);
        assertEquals(sooner.id(), received.get(0).id());
        assertTrue(received.get(0).received());
        assertTrue(requests.list("autre@club.ma", null).isEmpty());
        assertThrows(ObservationException.class, () -> requests.decline(later.id(), null, "autre@club.ma"));

        var scouts = requests.scouts();
        assertEquals("autre", scouts.get(0).name()); // the least busy, without his address
        assertEquals(2, scouts.get(1).open());
    }

    @Test
    void declinedOrCancelled() {
        ObservationRequest declined = requests.decline(ask(1, null).id(), " Déjà pris ", SCOUT);
        assertEquals(RequestStatus.DECLINED, declined.status());
        assertEquals("Déjà pris", declined.reason());
        assertThrows(ObservationException.class, () -> requests.decline(declined.id(), null, SCOUT));

        assertThrows(ObservationException.class, () -> requests.delete(declined.id(), SCOUT));
        requests.delete(declined.id(), RECRUITER);
        assertTrue(requests.list(SCOUT, null).isEmpty());
        assertNull(jdbc.queryForObject("select max(id) from observation_requests", Long.class));
    }

    @Test
    void onlyAnEnabledScoutCanBeSent() {
        jdbc.update("update users set enabled = false where email = ?", SCOUT);
        assertThrows(ObservationException.class, () -> ask(1, null));
        assertEquals(1, requests.scouts().size());
    }
}
