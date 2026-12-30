package com.scouthub.insights;

import com.scouthub.insights.InsightsDtos.FreshnessItem;
import com.scouthub.insights.InsightsDtos.FreshnessReport;
import com.scouthub.insights.InsightsDtos.QualityCheck;
import com.scouthub.insights.InsightsDtos.QualityReport;
import com.scouthub.insights.InsightsRepository.PlayerQualityRow;
import org.springframework.stereotype.Service;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

/** Freshness and quality of the data shown across the app. */
@Service
public class InsightsService {

    private final InsightsRepository repository;

    public InsightsService(InsightsRepository repository) {
        this.repository = repository;
    }

    public FreshnessReport freshness() {
        List<FreshnessItem> items = new ArrayList<>();
        items.add(item("players", "Joueurs", "Profils et statistiques par 90 minutes (Transfermarkt + FBref).",
                repository.players(), "Import manuel / script de saison"));
        items.add(item("seasons", "Saisons en cours", "Feuilles de match et totaux par saison (player_seasons).",
                repository.seasons(), "Script saisonnier"));
        items.add(item("photos", "Photos", "Têtes résolues via Wikidata et FotMob (aucune image stockée).",
                repository.photos(), "Cache local, vérification à la demande"));
        items.add(item("observations", "Observations terrain", "Notes prises au stade depuis l'application mobile.",
                repository.observations(), "Temps réel (mobile)"));
        items.add(item("reports", "Rapports de scouting", "Rapports indexés pour le Scout Copilot.",
                repository.reports(), "À la demande"));
        items.add(item("datasets", "Cohortes importées", "Fichiers CSV importés et contrôlés.",
                repository.datasets(), "À l'import"));
        return new FreshnessReport(now(), items);
    }

    public QualityReport quality() {
        PlayerQualityRow q = repository.playerQuality();
        long total = q.total();
        List<QualityCheck> checks = new ArrayList<>();
        checks.add(check("birth", "Date ou année de naissance", q.birth(), total,
                "Indispensable pour l'âge et la courbe de valeur."));
        checks.add(check("position", "Poste renseigné", q.position(), total,
                "Sans poste, le joueur n'entre ni dans les Statistical Twins ni dans la Mission."));
        checks.add(check("club", "Club actuel", q.club(), total,
                "Sans club, impossible de savoir d'où il part."));
        checks.add(check("value", "Valeur marchande", q.value(), total,
                "Nécessaire au calcul de la juste valeur et des alertes."));
        checks.add(check("minutes", "Temps de jeu", q.minutes(), total,
                "Un joueur sans minutes n'est pas comparable."));
        checks.add(check("eligible", "Au moins 450 minutes", q.eligible(), total,
                "Seuil de fiabilité statistique utilisé dans toute l'application."));
        checks.add(check("per90", "Statistiques par 90", q.per90(), total,
                "Buts et passes décisives par 90 minutes."));
        checks.add(check("contract", "Fin de contrat", q.contract(), total,
                "Alimente les alertes de fin de contrat et la Mission."));
        checks.add(check("nationality", "Nationalité", q.nationality(), total,
                "Utile aux filtres et aux quotas."));
        checks.add(check("foot", "Pied fort", q.foot(), total,
                "Filtre de recherche et contexte d'un poste."));
        checks.add(check("height", "Taille", q.height(), total,
                "Profil physique, notamment pour les gardiens et défenseurs."));
        checks.add(check("photo", "Photo résolue", q.photo(), total,
                "Sinon les initiales remplacent la photo."));
        checks.add(check("season", "Saison courante rattachée", q.season(), total,
                "Indique quelle saison couvrent les statistiques par 90."));
        InsightsRepository.DatasetQualityRow ds = repository.datasetQuality();
        double average = ds.averageScore() == null ? 0 : ds.averageScore();
        int overall = (int) Math.round(checks.stream().mapToDouble(QualityCheck::pct).average().orElse(0));
        return new QualityReport(now(), overall, total, ds.count(),
                ds.averageScore() == null ? null : Math.round(ds.averageScore() * 10) / 10.0, checks);
    }

    private static FreshnessItem item(String key, String label, String description,
                                      InsightsRepository.SourceRow row, String cadence) {
        return new FreshnessItem(key, label, description, row.count(), row.detail(), row.lastUpdated(), cadence);
    }

    private static QualityCheck check(String key, String label, long covered, long total, String hint) {
        double pct = total == 0 ? 0 : Math.round(1000.0 * covered / total) / 10.0;
        return new QualityCheck(key, label, covered, total, pct, hint);
    }

    private static OffsetDateTime now() {
        return OffsetDateTime.now(ZoneOffset.UTC);
    }
}
