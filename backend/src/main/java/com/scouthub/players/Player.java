package com.scouthub.players;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * A player (table {@code players}, created in V1). The id is the Transfermarkt player_id,
 * and the columns follow Saad's {@code players_clean} output.
 */
@Entity
@Table(name = "players")
public class Player {

    @Id
    @Column(name = "id")
    private Long id;

    @Column(name = "fbref_id", length = 20)
    private String fbrefId;

    @Column(name = "name", nullable = false, length = 150)
    private String name;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    /** Known for everyone; the only thing FBref gives for players Transfermarkt's export does not have. */
    @Column(name = "birth_year")
    private Short birthYear;

    @Column(name = "position", length = 30)
    private String position;

    @Column(name = "sub_position", length = 50)
    private String subPosition;

    @Column(name = "foot", length = 10)
    private String foot;

    @Column(name = "height_cm")
    private Integer heightCm;

    @Column(name = "nationality", length = 100)
    private String nationality;

    @Column(name = "country_of_birth", length = 100)
    private String countryOfBirth;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "club_id")
    private Club club;

    @Column(name = "league", length = 100)
    private String league;

    @Column(name = "contract_expiration")
    private LocalDate contractExpiration;

    @Column(name = "market_value_eur")
    private Long marketValueEur;

    @Column(name = "shirt_number")
    private Short shirtNumber;

    @Column(name = "estimated_value_eur")
    private Long estimatedValueEur;

    @Column(name = "minutes")
    private Integer minutes;

    @Column(name = "goals_p90")
    private Double goalsP90;

    @Column(name = "assists_p90")
    private Double assistsP90;

    @Column(name = "xg_p90")
    private Double xgP90;

    @Column(name = "prog_passes_p90")
    private Double progPassesP90;

    @Column(name = "prog_carries_p90")
    private Double progCarriesP90;

    @Column(name = "tackles_p90")
    private Double tacklesP90;

    @Column(name = "interceptions_p90")
    private Double interceptionsP90;

    @Column(name = "dribbles_p90")
    private Double dribblesP90;

    /** Season described by the per-90 figures and the minutes above. */
    @Column(name = "stats_season", insertable = false, updatable = false)
    private String statsSeason;

    @Column(name = "updated_at", insertable = false, updatable = false)
    private OffsetDateTime updatedAt;

    protected Player() {
        // for JPA
    }

    /** Test helper: players are normally read from the database. */
    Player(Long id, String name, String position, LocalDate birthDate, String nationality,
           String league, Long marketValueEur, Club club) {
        this.id = id;
        this.name = name;
        this.position = position;
        this.birthDate = birthDate;
        this.nationality = nationality;
        this.league = league;
        this.marketValueEur = marketValueEur;
        this.club = club;
    }

    public Long getId() { return id; }
    public String getFbrefId() { return fbrefId; }
    public String getName() { return name; }
    public Short getBirthYear() { return birthYear; }
    public LocalDate getBirthDate() { return birthDate; }
    public String getPosition() { return position; }
    public String getSubPosition() { return subPosition; }
    public String getFoot() { return foot; }
    public Integer getHeightCm() { return heightCm; }
    public String getNationality() { return nationality; }
    public String getCountryOfBirth() { return countryOfBirth; }
    public Club getClub() { return club; }
    public String getLeague() { return league; }
    public LocalDate getContractExpiration() { return contractExpiration; }
    public Long getMarketValueEur() { return marketValueEur; }
    public Short getShirtNumber() { return shirtNumber; }
    public Long getEstimatedValueEur() { return estimatedValueEur; }
    public Integer getMinutes() { return minutes; }
    public String getStatsSeason() { return statsSeason; }
    public Double getGoalsP90() { return goalsP90; }
    public Double getAssistsP90() { return assistsP90; }
    public Double getXgP90() { return xgP90; }
    public Double getProgPassesP90() { return progPassesP90; }
    public Double getProgCarriesP90() { return progCarriesP90; }
    public Double getTacklesP90() { return tacklesP90; }
    public Double getInterceptionsP90() { return interceptionsP90; }
    public Double getDribblesP90() { return dribblesP90; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
