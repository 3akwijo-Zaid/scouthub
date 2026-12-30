package com.scouthub.players;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Locale;

/**
 * Read access to players. The club is fetched with the page in one query so the
 * controller never triggers a lazy load after the transaction is closed.
 * <p>
 * String filters use {@code ""} (never {@code null}) for "no filter": PostgreSQL receives an
 * untyped null parameter as bytea, and {@code lower()} fails on it (same rule as
 * {@code UserRepository.search}).
 * <p>
 * Names are compared without accents: "fermin" finds Fermín, "odegaard" finds Ødegaard. The service
 * removes those of the search with {@link #plain}.
 */
public interface PlayerRepository extends JpaRepository<Player, Long> {

    String ACCENTED = "àáâãäåāăąçćčďđèéêëēėęěğģìíîïīįıķłľļñńňņòóôõöøőŕřśšşșťţțùúûüūůűųýÿźžż"
            + "ÀÁÂÃÄÅĀĂĄÇĆČĎĐÈÉÊËĒĖĘĚĞĢÌÍÎÏĪĮĶŁĽĻÑŃŇŅÒÓÔÕÖØŐŔŘŚŠŞȘŤŢȚÙÚÛÜŪŮŰŲÝŸŹŽŻ";
    String PLAIN = "aaaaaaaaacccddeeeeeeeeggiiiiiiiklllnnnnooooooorrsssstttuuuuuuuuyyzzz"
            + "aaaaaaaaacccddeeeeeeeeggiiiiiiklllnnnnooooooorrsssstttuuuuuuuuyyzzz";
    String NAME_MATCHES = "(:q = '' or cast(function('translate', lower(p.name), '" + ACCENTED + "', '" + PLAIN + "') as string)"
            + " like concat('%', :q, '%') escape '!')";

    /** The same text in lower case, without the accents that {@link #NAME_MATCHES} removes from names. */
    static String plain(String text) {
        StringBuilder result = new StringBuilder(text.length());
        for (char c : text.toLowerCase(Locale.ROOT).toCharArray()) {
            if (Character.getType(c) == Character.NON_SPACING_MARK) {
                continue; // an accent sent apart from its letter
            }
            int at = ACCENTED.indexOf(c);
            result.append(at < 0 ? c : PLAIN.charAt(at));
        }
        return result.toString();
    }

    @EntityGraph(attributePaths = "club")
    @Query("select p from Player p where " + NAME_MATCHES + """

              and (:position = '' or lower(p.position) = lower(:position))
              and (:league = '' or lower(p.league) = lower(:league))
              and (:clubId is null or p.club.id = :clubId)
            """)
    Page<Player> search(@Param("q") String query,
                        @Param("position") String position,
                        @Param("league") String league,
                        @Param("clubId") Long clubId,
                        Pageable pageable);

    /** Same search with the richer filters of the players page (value, foot, nationality, contract). */
    @EntityGraph(attributePaths = "club")
    @Query("select p from Player p where " + NAME_MATCHES + """

              and (:position = '' or lower(p.position) = lower(:position))
              and (:league = '' or lower(p.league) = lower(:league))
              and (:clubId is null or p.club.id = :clubId)
              and (:minValue is null or p.marketValueEur >= :minValue)
              and (:maxValue is null or p.marketValueEur <= :maxValue)
              and (:foot = '' or lower(coalesce(p.foot, '')) = lower(:foot))
              and (:nationality = '' or lower(coalesce(p.nationality, '')) like lower(concat('%', :nationality, '%')) escape '!')
              and (:contractBefore is null or p.contractExpiration <= :contractBefore)
              and (:contractAfter is null or p.contractExpiration >= :contractAfter)
            """)
    Page<Player> searchFiltered(@Param("q") String query,
                                @Param("position") String position,
                                @Param("league") String league,
                                @Param("clubId") Long clubId,
                                @Param("minValue") Long minValue,
                                @Param("maxValue") Long maxValue,
                                @Param("foot") String foot,
                                @Param("nationality") String nationality,
                                @Param("contractBefore") LocalDate contractBefore,
                                @Param("contractAfter") LocalDate contractAfter,
                                Pageable pageable);
}
