package com.scouthub.players;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** A club (table {@code clubs}, id = Transfermarkt club_id, created in V1). */
@Entity
@Table(name = "clubs")
public class Club {

    @Id
    @Column(name = "id")
    private Long id;

    @Column(name = "name", nullable = false, length = 150)
    private String name;

    @Column(name = "league", length = 100)
    private String league;

    @Column(name = "country", length = 100)
    private String country;

    protected Club() {
        // for JPA
    }

    /** Test helper: clubs are normally read from the database. */
    Club(Long id, String name, String league, String country) {
        this.id = id;
        this.name = name;
        this.league = league;
        this.country = country;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getLeague() { return league; }
    public String getCountry() { return country; }
}
