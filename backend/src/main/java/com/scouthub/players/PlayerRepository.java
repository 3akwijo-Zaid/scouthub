package com.scouthub.players;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Read access to players. The club is fetched with the page in one query so the
 * controller never triggers a lazy load after the transaction is closed.
 * <p>
 * String filters use {@code ""} (never {@code null}) for "no filter": PostgreSQL receives an
 * untyped null parameter as bytea, and {@code lower()} fails on it (same rule as
 * {@code UserRepository.search}).
 */
public interface PlayerRepository extends JpaRepository<Player, Long> {

    @EntityGraph(attributePaths = "club")
    @Query("""
            select p from Player p
            where (:q = '' or lower(p.name) like lower(concat('%', :q, '%')) escape '!')
              and (:position = '' or lower(p.position) = lower(:position))
              and (:league = '' or lower(p.league) = lower(:league))
              and (:clubId is null or p.club.id = :clubId)
            """)
    Page<Player> search(@Param("q") String query,
                        @Param("position") String position,
                        @Param("league") String league,
                        @Param("clubId") Long clubId,
                        Pageable pageable);
}
