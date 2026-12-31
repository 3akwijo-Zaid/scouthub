package com.scouthub.reports;

import com.scouthub.copilot.dto.ReportSummary;
import com.scouthub.observations.Verdict;
import com.scouthub.observations.dto.ObservationDtos.Observation;
import com.scouthub.players.dto.PlayerDto;
import com.scouthub.talents.dto.TalentDtos.PlayerSeasons;
import com.scouthub.talents.dto.TalentDtos.SeasonFigures;
import com.scouthub.twins.dto.TwinDtos.MetricGap;
import com.scouthub.twins.dto.TwinDtos.TwinMatch;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * The report as one LaTeX document: a light, airy profile sheet in ScoutHub's navy, blue and
 * green identity. A dark hero band carries the player's photo and club crest, followed by
 * white cards, large type and generous spacing so the document reads comfortably on screen
 * or on paper. One preamble and a handful of macros (\shhead, \shcard, \shcallout, \shstat,
 * \shbar, \shphoto, \shcrest) keep every page consistent; all text passes through {@link #esc}.
 */
final class LatexReportTemplate {

    private LatexReportTemplate() {
    }

    static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMMM uuuu", Locale.FRANCE);

    /** Transfermarkt competition codes mapped to names a reader recognises at a glance. */
    private static final Map<String, String> LEAGUE_NAMES = Map.ofEntries(
            Map.entry("FR1", "Ligue 1"),
            Map.entry("ES1", "LaLiga"),
            Map.entry("GB1", "Premier League"),
            Map.entry("IT1", "Serie A"),
            Map.entry("L1", "Bundesliga"),
            Map.entry("PO1", "Liga Portugal"),
            Map.entry("NL1", "Eredivisie"),
            Map.entry("BE1", "Pro League"),
            Map.entry("TR1", "Süper Lig"));

    /** Readable championship name for a competition code; unknown codes are shown as-is. */
    static String leagueName(String league) {
        if (league == null || league.isBlank()) {
            return "--";
        }
        return LEAGUE_NAMES.getOrDefault(league.trim().toUpperCase(Locale.ROOT), league);
    }

    /** One row of the performance table: the per-90 figure and its rank among the role's peers. */
    record PerfRow(String label, double value, Integer percentile, boolean strong) {
    }

    /** One reachable championship of the virtual transfer. */
    record TransferRow(String league, Integer change, String bestLabel, Integer bestPercentile, int field) {
    }

    /** Career aggregates over every season in the base. */
    record Career(int seasons, int matches, int minutes, int goals, int assists) {
    }

    /** The step between the two most recent seasons for one raw volume. */
    record TrendRow(String label, int before, int now, int delta) {
    }

    /** Everything the head-to-head page needs; null when the player has no twin. */
    record Duel(String targetName, String targetLine, String twinName, String twinLine, double score,
                Double valueRatio, List<MetricGap> breakdown, List<TwinMatch> twins) {
    }

    /** Images downloaded next to the source, keyed by file base name (photo-target, crest-twin...). */
    record Input(PlayerDto player, String roleLine, String seasonLabel, LocalDate generated,
                 List<PerfRow> perf, int peerCount, PlayerSeasons seasons, List<SeasonFigures> history,
                 Career career, List<TrendRow> trend, List<TransferRow> transfers, Duel duel,
                 List<Observation> observations, List<ReportSummary> reports, Set<String> images) {
    }

    static String document(Input in) {
        StringBuilder tex = new StringBuilder(1 << 16);
        preamble(tex);
        hero(tex, in);
        metrics(tex, in.player());
        profileCards(tex, in);
        performance(tex, in);
        pageTwo(tex, in);
        pageThree(tex, in);
        tex.append("\\label{lastpage}\n\\end{document}\n");
        return printable(tex.toString());
    }

    private static void preamble(StringBuilder tex) {
        tex.append("""
                \\documentclass[11pt,a4paper]{article}
                \\usepackage[utf8]{inputenc}
                \\usepackage[T1]{fontenc}
                \\usepackage[french]{babel}
                \\usepackage[scaled=0.96]{helvet}
                \\renewcommand{\\familydefault}{\\sfdefault}
                \\usepackage[a4paper,top=13mm,bottom=16mm,left=14mm,right=14mm,headheight=0pt,footskip=9mm]{geometry}
                \\usepackage{graphicx}
                \\usepackage{xcolor}
                \\usepackage{colortbl}
                \\usepackage{array}
                \\usepackage{tabularx}
                \\usepackage{booktabs}
                \\usepackage{fancyhdr}
                \\usepackage{ragged2e}
                \\usepackage{microtype}
                \\usepackage{textcomp}
                \\setlength{\\parindent}{0pt}
                \\renewcommand{\\arraystretch}{1.25}
                \\definecolor{paper}{HTML}{F5F7FB}
                \\definecolor{ink}{HTML}{14213D}
                \\definecolor{navy}{HTML}{0D1B2A}
                \\definecolor{white}{HTML}{FFFFFF}
                \\definecolor{soft}{HTML}{EEF3FA}
                \\definecolor{soft2}{HTML}{E3EBF6}
                \\definecolor{line}{HTML}{D6E0EE}
                \\definecolor{muted}{HTML}{64748B}
                \\definecolor{accent}{HTML}{22C55E}
                \\definecolor{accentdark}{HTML}{15803D}
                \\definecolor{greensoft}{HTML}{EAF8EF}
                \\definecolor{blue}{HTML}{2563EB}
                \\definecolor{bluesoft}{HTML}{E9F1FE}
                \\definecolor{red}{HTML}{DC2626}
                \\definecolor{redsoft}{HTML}{FDECEC}
                \\pagecolor{paper}
                \\newcolumntype{L}[1]{>{\\leavevmode\\raggedright\\arraybackslash}p{#1}}
                \\newcolumntype{R}[1]{>{\\leavevmode\\raggedleft\\arraybackslash}p{#1}}
                \\newcommand{\\shneed}[1]{\\par\\penalty-100\\begingroup\\setlength{\\dimen0}{#1}\\dimen2\\pagegoal\\advance\\dimen2-\\pagetotal\\ifdim\\dimen0>\\dimen2\\ifdim\\dimen2>0pt\\vfil\\fi\\break\\fi\\endgroup}
                \\newcommand{\\shhead}[2]{\\par\\vspace{4mm}\\noindent{\\setlength{\\fboxsep}{1.3mm}\\colorbox{accent}{\\textcolor{ink}{\\footnotesize\\bfseries #1}}}\\hspace{2.6mm}{\\color{ink}\\fontsize{15}{18}\\selectfont\\bfseries #2}\\par\\vspace{2.2mm}\\nopagebreak[4]}
                \\newcommand{\\shlabel}[1]{\\par\\vspace{2.5mm}\\noindent{\\color{muted}\\small\\bfseries #1}\\par\\vspace{1.2mm}\\nopagebreak[4]}
                \\newcommand{\\shcard}[1]{{\\setlength{\\fboxsep}{3.2mm}\\noindent\\fcolorbox{line}{white}{\\parbox[t]{\\dimexpr\\linewidth-2\\fboxsep-2\\fboxrule\\relax}{#1}}}\\par}
                \\newcommand{\\shcallout}[3]{{\\setlength{\\fboxsep}{3.4mm}\\noindent\\fcolorbox{#2}{#1}{\\parbox[t]{\\dimexpr\\linewidth-2\\fboxsep-2\\fboxrule\\relax}{#3}}}\\par}
                \\newlength{\\shLh}\\newlength{\\shRh}\\newlength{\\shH}\\newsavebox{\\shLbox}\\newsavebox{\\shRbox}
                \\newcommand{\\shcardpair}[6]{\\setlength{\\fboxsep}{3.2mm}\\sbox{\\shLbox}{\\parbox[t]{\\dimexpr0.5\\linewidth-1.5mm-2\\fboxsep-2\\fboxrule\\relax}{\\leavevmode #3}}\\sbox{\\shRbox}{\\parbox[t]{\\dimexpr0.5\\linewidth-1.5mm-2\\fboxsep-2\\fboxrule\\relax}{\\leavevmode #6}}\\setlength{\\shLh}{\\dimexpr\\ht\\shLbox+\\dp\\shLbox\\relax}\\setlength{\\shRh}{\\dimexpr\\ht\\shRbox+\\dp\\shRbox\\relax}\\setlength{\\shH}{\\shLh}\\ifdim\\shRh>\\shH\\setlength{\\shH}{\\shRh}\\fi\\noindent\\fcolorbox{#2}{#1}{\\parbox[t][\\shH][t]{\\dimexpr0.5\\linewidth-1.5mm-2\\fboxsep-2\\fboxrule\\relax}{\\leavevmode #3}}\\hfill\\fcolorbox{#5}{#4}{\\parbox[t][\\shH][t]{\\dimexpr0.5\\linewidth-1.5mm-2\\fboxsep-2\\fboxrule\\relax}{\\leavevmode #6}}\\par}
                \\newcommand{\\shstat}[2]{{\\setlength{\\fboxsep}{3.2mm}\\fcolorbox{line}{white}{\\parbox[c][17mm][c]{\\dimexpr\\linewidth-2\\fboxsep-2\\fboxrule\\relax}{\\centering{\\color{muted}\\footnotesize #1}\\par\\vspace{1mm}{\\color{ink}\\fontsize{15}{18}\\selectfont\\bfseries #2}}}}\\par}
                \\newcommand{\\shbar}[1]{\\makebox[44mm][l]{\\color{soft2}\\rule{44mm}{2.6mm}\\kern-44mm\\color{accent}\\rule{#1mm}{2.6mm}}}
                \\newcommand{\\shphoto}[2]{{\\setlength{\\fboxsep}{1.4mm}\\IfFileExists{#2}{\\fcolorbox{#1}{white}{\\includegraphics[height=30mm]{#2}}}{\\fcolorbox{#1}{white}{\\parbox[c][30mm][c]{22mm}{\\centering\\scriptsize\\color{muted}photo\\\\indisponible}}}}}
                \\newcommand{\\shcrest}[1]{\\IfFileExists{#1}{{\\setlength{\\fboxsep}{0.9mm}\\colorbox{white}{\\includegraphics[height=5.4mm]{#1}}}}{}}
                \\newcommand{\\shpill}[2]{{\\setlength{\\fboxsep}{1.1mm}\\colorbox{#1}{#2}}}
                \\arrayrulecolor{line}
                \\pagestyle{fancy}
                \\fancyhf{}
                \\renewcommand{\\headrulewidth}{0pt}
                \\renewcommand{\\footrulewidth}{0pt}
                \\fancyfoot[L]{\\color{muted}\\scriptsize ScoutHub \\textperiodcentered{} rapport joueur}
                \\fancyfoot[R]{\\color{muted}\\scriptsize Page \\thepage{} / \\pageref{lastpage}}
                \\begin{document}
                \\color{ink}
                """);
    }

    /** Navy hero band: kicker, big name, role with crest, season chip and headshot. */
    private static void hero(StringBuilder tex, Input in) {
        PlayerDto p = in.player();
        tex.append("{\\setlength{\\fboxsep}{5.5mm}\\colorbox{navy}{\\parbox{\\dimexpr\\linewidth-2\\fboxsep\\relax}{\\color{white}%\n");
        tex.append("\\noindent\\begin{minipage}[c]{0.73\\linewidth}\\raggedright\n");
        tex.append("{\\color{accent}\\footnotesize\\bfseries SCOUTHUB \\textperiodcentered{} FICHE JOUEUR}\\par\\vspace{2mm}\n");
        tex.append("{\\fontsize{30}{33}\\selectfont\\bfseries ").append(esc(p.name())).append("}\\par\\vspace{2.5mm}\n");
        tex.append("{\\large \\shcrest{crest-target.png} ").append(esc(in.roleLine())).append("}\\par\\vspace{3.5mm}\n");
        tex.append("{\\setlength{\\fboxsep}{1.2mm}\\colorbox{accent}{\\textcolor{ink}{\\scriptsize\\bfseries SAISON ")
                .append(esc(in.seasonLabel())).append("}}}\\hspace{2.2mm}\n");
        tex.append("{\\small\\color{soft2}généré le ").append(esc(in.generated().format(DAY)))
                .append(" \\textperiodcentered{} réf. n° ").append(p.id()).append("}\\par\n");
        tex.append("\\end{minipage}\\hfill\n");
        tex.append("\\begin{minipage}[c]{0.23\\linewidth}\\centering\\shphoto{accent}{photo-target.png}\\end{minipage}}}}\n");
    }

    /** Four big numbers under the hero: market value, model range, age, contract end. */
    private static void metrics(StringBuilder tex, PlayerDto p) {
        tex.append("\\par\\vspace{3.5mm}\n");
        tex.append("\\begin{tabularx}{\\linewidth}{@{}X@{\\hspace{2.8mm}}X@{\\hspace{2.8mm}}X@{\\hspace{2.8mm}}X@{}}\n");
        tex.append("\\shstat{Valeur marché}{").append(esc(moneyShort(p.marketValue()))).append("} &\n");
        String range = esc(rangeShort(p));
        if (range.length() > 14) {
            range = "{\\fontsize{12}{14}\\selectfont " + range + "}";
        }
        tex.append("\\shstat{Estimation modèle}{").append(range).append("} &\n");
        tex.append("\\shstat{Âge}{").append(p.age() == null ? "--" : p.age() + " ans").append("} &\n");
        tex.append("\\shstat{Fin de contrat}{")
                .append(p.contractExpiration() == null ? "--" : esc(DAY.format(p.contractExpiration()))).append("}\n");
        tex.append("\\end{tabularx}\\par\n");
    }

    /** Identity card beside a tinted reading card with the value signal and the player's strengths. */
    private static void profileCards(StringBuilder tex, Input in) {
        PlayerDto p = in.player();
        String identity = "{\\color{blue}\\scriptsize\\bfseries CARTE D'IDENTITÉ}\\par\\vspace{2.5mm}\n"
                + "\\begin{tabularx}{\\linewidth}{@{}X X@{}}\n"
                + "{\\color{muted}\\small Nationalité}\\par{\\bfseries " + esc(orDash(p.nationality())) + "} & "
                + "{\\color{muted}\\small Pied fort}\\par{\\bfseries " + esc(foot(p.foot())) + "}\\\\[2mm]\n"
                + "{\\color{muted}\\small Taille}\\par{\\bfseries "
                + (p.heightCm() == null ? "--" : p.heightCm() + " cm") + "} & "
                + "{\\color{muted}\\small Minutes jouées}\\par{\\bfseries " + num(p.minutes()) + "}\n"
                + "\\end{tabularx}";

        String bg;
        String border;
        String fg;
        String title;
        String body;
        String signal = p.signal() == null ? "" : p.signal().toUpperCase(Locale.ROOT);
        switch (signal) {
            case "UNDERVALUED" -> {
                bg = "greensoft";
                border = "accent";
                fg = "accentdark";
                title = "Sous-évalué sur le marché";
                body = "La valeur marché (" + moneyShort(p.marketValue()) + ") se situe sous la fourchette estimée par le modèle ("
                        + rangeShort(p) + ").";
            }
            case "OVERVALUED" -> {
                bg = "redsoft";
                border = "red";
                fg = "red";
                title = "Surévalué sur le marché";
                body = "La valeur marché (" + moneyShort(p.marketValue()) + ") dépasse la fourchette estimée par le modèle ("
                        + rangeShort(p) + ").";
            }
            case "FAIR" -> {
                bg = "bluesoft";
                border = "blue";
                fg = "blue";
                title = "Dans la fourchette du modèle";
                body = "La valeur marché (" + moneyShort(p.marketValue()) + ") est cohérente avec l'estimation ("
                        + rangeShort(p) + ").";
            }
            default -> {
                bg = "soft";
                border = "line";
                fg = "blue";
                title = "Estimation non disponible";
                body = "Le modèle n'a pas encore calculé de fourchette pour ce joueur.";
            }
        }
        List<String> strengths = new ArrayList<>();
        for (PerfRow r : in.perf()) {
            if (r.strong() && r.percentile() != null) {
                strengths.add(esc(r.label()) + " (" + r.percentile() + "\\,\\%)");
            }
        }
        String reading = "{\\color{" + fg + "}\\scriptsize\\bfseries LECTURE DU PROFIL}\\par\\vspace{1.5mm}\n"
                + "{\\color{" + fg + "}\\fontsize{14}{17}\\selectfont\\bfseries " + esc(title) + "}\\par\\vspace{1.2mm}\n"
                + "{\\small " + esc(body) + "}";
        if (!strengths.isEmpty()) {
            reading += "\\par\\vspace{1.8mm}\n{\\small\\textbf{Points forts :} " + String.join(" \\textperiodcentered{} ", strengths) + "}";
        }

        tex.append("\\par\\vspace{3.2mm}\n");
        tex.append("\\shcardpair{white}{line}{").append(identity).append("}{")
                .append(bg).append("}{").append(border).append("}{").append(reading).append("}\n");
    }

    /** Full-width performance table inside a white card, with large green percentile bars. */
    private static void performance(StringBuilder tex, Input in) {
        tex.append(in.perf().isEmpty() ? "\\shneed{38mm}\n" : "\\shneed{92mm}\n");
        tex.append("\\shhead{PERFORMANCE}{Par 90 minutes}\n");
        int strong = strongCount(in.perf());
        tex.append("{\\small\\color{muted}Rangs parmi les joueurs du même poste (450 minutes minimum), toutes ligues confondues.")
                .append(strong > 0 ? " Points forts : " + strong + " statistique(s) devant 80\\,\\% des pairs." : "")
                .append(" Saison ").append(esc(in.seasonLabel())).append(".}\\par\\vspace{2.3mm}\n");
        if (in.perf().isEmpty()) {
            tex.append("\\shcallout{soft}{line}{{\\color{blue}\\bfseries Statistiques indisponibles}\\par\\vspace{1mm}"
                    + "{\\small Les statistiques de gardien ou non vérifiées ne sont pas publiées : appuyez le jugement sur "
                    + "les observations et les rapports.}}\n");
            return;
        }
        tex.append("\\shcard{\\renewcommand{\\arraystretch}{1.32}\n");
        tex.append("\\begin{tabularx}{\\linewidth}{@{}>{\\leavevmode\\raggedright\\arraybackslash}X>{\\leavevmode\\raggedleft\\arraybackslash}p{16mm}>{\\leavevmode\\raggedright\\arraybackslash}p{44mm}>{\\leavevmode\\raggedleft\\arraybackslash}p{12mm}@{}}\n");
        tex.append("\\rowcolor{soft}{\\color{muted}\\small\\bfseries Statistique} & {\\color{muted}\\small\\bfseries Par 90} & {\\color{muted}\\small\\bfseries Rang parmi les pairs} & {\\color{muted}\\small\\bfseries \\%}\\\\[1mm]\n\\hline\n");
        for (PerfRow r : in.perf()) {
            String label = (r.strong() ? "{\\color{accentdark}$\\bullet$} " : "")
                    + (r.strong() ? "{\\bfseries " + esc(r.label()) + "}" : esc(r.label()));
            String pct = r.percentile() == null ? "--"
                    : "{\\bfseries\\color{" + (r.percentile() >= 80 ? "accentdark" : "ink") + "}" + r.percentile() + "\\,\\%}";
            tex.append(label).append(" & ").append(n2(r.value()))
                    .append(" & \\shbar{").append(barWidth(r.percentile())).append("} & ").append(pct)
                    .append("\\\\[0.6mm]\\hline\n");
        }
        tex.append("\\end{tabularx}}\\par\n");
    }

    private static void pageTwo(StringBuilder tex, Input in) {
        tex.append("\\newpage\n");
        tex.append(in.history().isEmpty() ? "\\shneed{40mm}\n" : "\\shneed{60mm}\n");
        tex.append("\\shhead{PARCOURS}{Saison par saison}\n");
        tex.append("{\\small\\color{muted}").append(in.career().seasons())
                .append(" saison(s) en base ; volumes bruts, championnats des cinq grands pays.}\\par\\vspace{2.3mm}\n");
        if (in.history().isEmpty()) {
            tex.append("\\shcallout{bluesoft}{blue}{{\\color{blue}\\fontsize{13}{16}\\selectfont\\bfseries Pas encore de saisons détaillées}"
                    + "\\par\\vspace{1.2mm}{\\small Le jeu de données ne contient pas encore le détail saison par saison de ce joueur "
                    + "(clubs, minutes, buts, passes décisives). Les chiffres de la saison en cours restent ceux de la page 1 ; "
                    + "le parcours s'enrichira dès qu'une saison sera importée.}}\n");
        } else {
            tex.append("\\shcard{\\footnotesize\\setlength{\\tabcolsep}{3.1pt}\\renewcommand{\\arraystretch}{1.35}\n");
            tex.append("\\begin{tabular}{L{15mm}L{34mm}L{24mm}R{9mm}R{9mm}R{12mm}R{8mm}R{8mm}R{8mm}R{9mm}R{9mm}}\\hline\n");
            tex.append("\\rowcolor{soft}{\\color{muted}\\bfseries SAISON} & {\\color{muted}\\bfseries CLUB} & {\\color{muted}\\bfseries CHAMP.} & {\\color{muted}M} & {\\color{muted}TIT.} & {\\color{muted}MIN.} & {\\color{muted}BUTS} & {\\color{muted}xG} & {\\color{muted}DÉC.} & {\\color{muted}B/90} & {\\color{muted}D/90}\\\\ \\hline\n");
            for (SeasonFigures s : in.history()) {
                String b90 = s.minutes() > 0 && s.goals() != null ? n2(s.goals() * 90.0 / s.minutes()) : "--";
                String d90 = s.minutes() > 0 && s.assists() != null ? n2(s.assists() * 90.0 / s.minutes()) : "--";
                tex.append(esc(season(s.season()))).append(" & ").append(esc(orDash(s.club()))).append(" & ")
                        .append(esc(orDash(leagueName(s.league())))).append(" & ").append(orDash(num(s.matches()))).append(" & ")
                        .append(orDash(num(s.starts()))).append(" & ").append(num(s.minutes())).append(" & ")
                        .append(orDash(num(s.goals()))).append(" & ").append(orDash(n1(s.xg()))).append(" & ")
                        .append(orDash(num(s.assists()))).append(" & ").append(b90).append(" & ").append(d90).append("\\\\ \\hline\n");
            }
            tex.append("\\rowcolor{soft}{\\color{accentdark}\\bfseries TOTAL BASE} & {\\bfseries ")
                    .append(in.career().seasons()).append(" saison(s)} & -- & ")
                    .append(in.career().matches()).append(" & -- & ").append(in.career().minutes()).append(" & ")
                    .append(in.career().goals()).append(" & -- & ").append(in.career().assists()).append(" & ")
                    .append(in.career().minutes() > 0 ? n2(in.career().goals() * 90.0 / in.career().minutes()) : "--")
                    .append(" & ").append(in.career().minutes() > 0 ? n2(in.career().assists() * 90.0 / in.career().minutes()) : "--")
                    .append("\\\\ \\hline\\end{tabular}}\\par\n");
        }

        if (!in.trend().isEmpty()) {
            tex.append("\\vspace{2mm}{\\color{ink}\\bfseries\\small Deux dernières saisons}\\par\\vspace{1.2mm}\n");
            tex.append("\\shcard{\\renewcommand{\\arraystretch}{1.3}\n");
            tex.append("\\begin{tabularx}{\\linewidth}{@{}X R{22mm} R{22mm} R{22mm}@{}}\\hline\n");
            tex.append("\\rowcolor{soft}{\\color{muted}\\small\\bfseries Mesure} & {\\color{muted}\\small\\bfseries Précédente} & {\\color{muted}\\small\\bfseries Dernière} & {\\color{muted}\\small\\bfseries Évolution}\\\\ \\hline\n");
            for (TrendRow t : in.trend()) {
                String delta = t.delta() == 0 ? "stable" : (t.delta() > 0 ? "+" : "$-$") + Math.abs(t.delta());
                tex.append(esc(t.label())).append(" & ").append(t.before()).append(" & ").append(t.now())
                        .append(" & {\\bfseries\\color{").append(t.delta() >= 0 ? "accentdark" : "red").append("}")
                        .append(delta).append("}\\\\ \\hline\n");
            }
            tex.append("\\end{tabularx}}\\par\n");
            tex.append("{\\scriptsize\\color{muted}Des volumes qui montent peuvent suivre un temps de jeu plus long : les valeurs par 90 disent si la production a progressé.}\\par\n");
        }

        // Virtual transfer: the same per-90 profile ranked among the players of every other championship.
        tex.append("\\shneed{70mm}\n");
        tex.append("\\shhead{PROJECTION}{Et si le joueur changeait de championnat ?}\n");
        tex.append("{\\small\\color{muted}Mêmes statistiques, classées parmi les joueurs du poste dans chaque championnat ; niveau non corrigé.}\\par\\vspace{2.3mm}\n");
        if (in.transfers().isEmpty()) {
            tex.append("\\shcallout{soft}{line}{{\\color{blue}\\bfseries Pas assez de joueurs comparables}\\par\\vspace{1mm}"
                    + "{\\small Ce poste ne compte pas assez de joueurs évalués dans les autres championnats pour calculer un transfert virtuel fiable.}}\n");
        } else {
            tex.append("\\shcard{\\renewcommand{\\arraystretch}{1.28}\n");
            tex.append("\\begin{tabularx}{\\linewidth}{@{}L{36mm}L{26mm}X R{20mm}@{}}\\hline\n");
            tex.append("\\rowcolor{soft}{\\color{muted}\\small\\bfseries Championnat} & {\\color{muted}\\small\\bfseries Rang moyen} & {\\color{muted}\\small\\bfseries Meilleure statistique} & {\\color{muted}\\small\\bfseries Pairs}\\\\ \\hline\n");
            for (TransferRow t : in.transfers()) {
                String delta;
                if (t.change() == null) {
                    delta = "{\\color{muted}--}";
                } else if (Math.abs(t.change()) < 3) {
                    delta = "{\\color{muted}\\bfseries stable}";
                } else if (t.change() > 0) {
                    delta = "{\\color{accentdark}\\bfseries +" + t.change() + " pts}";
                } else {
                    delta = "{\\color{red}\\bfseries $-$" + Math.abs(t.change()) + " pts}";
                }
                tex.append("{\\bfseries ").append(esc(leagueName(t.league()))).append("} & ").append(delta)
                        .append(" & ").append(t.bestLabel() == null ? "--" : esc(t.bestLabel()) + " \\textperiodcentered{} {\\color{accentdark}\\bfseries "
                                + t.bestPercentile() + "\\,\\%}")
                        .append(" & {\\color{muted}").append(t.field()).append(" joueurs}\\\\ \\hline\n");
            }
            tex.append("\\end{tabularx}}\\par\\vspace{1mm}\n");
            tex.append("{\\scriptsize\\color{muted}Ce n'est pas une prédiction : marquer autant face à de meilleures défenses serait plus difficile.}\\par\n");
        }

    }

    private static void pageThree(StringBuilder tex, Input in) {
        tex.append(in.duel() == null ? "\\shneed{45mm}\n" : "\\shneed{147mm}\n");
        tex.append("\\shhead{COMPARAISON}{Jumeau statistique}\n");
        if (in.duel() == null) {
            tex.append("\\shcallout{soft}{line}{{\\color{blue}\\bfseries Comparaison indisponible}\\par\\vspace{1mm}"
                    + "{\\small Aucun jumeau statistique n'est disponible pour ce joueur (statistiques non vérifiées ou poste de gardien).}}\\par\n");
        } else {
            Duel d = in.duel();
            tex.append("\\shcard{\\makebox[\\linewidth][c]{%\n");
            tex.append("\\begin{tabular}{@{}>{\\leavevmode\\centering\\arraybackslash}p{56mm}>{\\leavevmode\\centering\\arraybackslash}p{34mm}>{\\leavevmode\\centering\\arraybackslash}p{56mm}@{}}\n");
            tex.append("\\shphoto{blue}{photo-target.png} & ");
            tex.append("{\\color{accentdark}\\fontsize{28}{30}\\selectfont\\bfseries ").append(n1(d.score()))
                    .append("\\,\\%}\\par\\vspace{0.8mm}{\\color{muted}\\scriptsize\\bfseries DE PROFIL COMMUN} & ");
            tex.append("\\shphoto{accent}{photo-twin.png}\\\\[1.5mm]\n");
            tex.append("{\\color{blue}\\bfseries\\large ").append(esc(d.targetName())).append("} & & {\\color{accentdark}\\bfseries\\large ")
                    .append(esc(d.twinName())).append("}\\\\[1mm]\n");
            String[] targetRole = splitRole(d.targetLine());
            String[] twinRole = splitRole(d.twinLine());
            tex.append("{\\small\\color{muted}\\shcrest{crest-target.png} ").append(esc(orDash(targetRole[0])));
            if (!targetRole[1].isBlank()) {
                tex.append("\\par\\vspace{0.4mm}{\\scriptsize\\color{muted}").append(esc(targetRole[1])).append("}");
            }
            tex.append("} & & ");
            tex.append("{\\small\\color{muted}\\shcrest{crest-twin.png} ").append(esc(orDash(twinRole[0])));
            if (!twinRole[1].isBlank()) {
                tex.append("\\par\\vspace{0.4mm}{\\scriptsize\\color{muted}").append(esc(twinRole[1])).append("}");
            }
            tex.append("}\n");
            tex.append("\\end{tabular}}}\\par\n");

            tex.append("\\shlabel{DUEL STATISTIQUE}\n");
            tex.append("\\shcard{\\renewcommand{\\arraystretch}{1.28}\n");
            tex.append("\\begin{tabularx}{\\linewidth}{@{}>{\\leavevmode\\raggedright\\arraybackslash}X>{\\leavevmode\\raggedleft\\arraybackslash}p{16mm}>{\\leavevmode\\raggedleft\\arraybackslash}p{16mm}>{\\leavevmode\\raggedleft\\arraybackslash}p{16mm}>{\\leavevmode\\raggedleft\\arraybackslash}p{16mm}>{\\leavevmode\\raggedleft\\arraybackslash}p{18mm}@{}}\n");
            tex.append("\\rowcolor{soft}{\\color{muted}\\small\\bfseries Statistique} & \\multicolumn{2}{c}{\\color{blue}\\small\\bfseries ")
                    .append(esc(upper(d.targetName())))
                    .append("} & \\multicolumn{2}{c}{\\color{accentdark}\\small\\bfseries ")
                    .append(esc(upper(d.twinName())))
                    .append("} & {\\color{muted}\\small\\bfseries Écart}\\\\ \n");
            tex.append("\\rowcolor{soft} & {\\color{muted}\\scriptsize Par 90} & {\\color{muted}\\scriptsize Rang} & {\\color{muted}\\scriptsize Par 90} & {\\color{muted}\\scriptsize Rang} & \\\\ \\hline\n");
            for (MetricGap m : d.breakdown()) {
                int gap = (int) Math.round(m.twinPercentile() - m.targetPercentile());
                String gapText = Math.abs(gap) < 5 ? "{\\color{muted}proche}"
                        : (gap > 0 ? "{\\color{accentdark}\\bfseries +" : "{\\color{red}\\bfseries $-$") + Math.abs(gap) + " pts}";
                tex.append(esc(m.label()))
                        .append(" & \\cellcolor{bluesoft}{\\bfseries ").append(n2(m.targetValue()))
                        .append("} & \\cellcolor{bluesoft}").append(Math.round(m.targetPercentile())).append("\\,\\%")
                        .append(" & \\cellcolor{greensoft}{\\bfseries ").append(n2(m.twinValue()))
                        .append("} & \\cellcolor{greensoft}").append(Math.round(m.twinPercentile())).append("\\,\\%")
                        .append(" & ").append(gapText).append("\\\\ \\hline\n");
            }
            tex.append("\\end{tabularx}}\\par\n");

            if (!d.twins().isEmpty()) {
                tex.append("\\shneed{62mm}\n\\shlabel{PROFILS LES PLUS PROCHES}\n");
                tex.append("\\shcard{\\renewcommand{\\arraystretch}{1.16}\\setlength{\\tabcolsep}{3.5pt}\n");
                tex.append("\\begin{tabularx}{\\linewidth}{@{}>{\\leavevmode}p{7mm}>{\\leavevmode\\raggedright\\arraybackslash}X L{43mm} R{16mm} R{20mm} R{16mm}@{}}\\hline\n");
                tex.append("\\rowcolor{soft}{\\color{muted}\\small\\bfseries \\#} & {\\color{muted}\\small\\bfseries Joueur} & {\\color{muted}\\small\\bfseries Club} & {\\color{muted}\\small\\bfseries Profil} & {\\color{muted}\\small\\bfseries Valeur} & {\\color{muted}\\small\\bfseries Ratio}\\\\ \\hline\n");
                int rank = 1;
                for (TwinMatch t : d.twins()) {
                    tex.append("{\\color{accentdark}\\bfseries ").append(rank++).append("} & {\\bfseries ")
                            .append(esc(t.player().name())).append("} & {\\color{muted}").append(esc(orDash(t.player().club())))
                            .append("} & ").append(n1(t.score())).append("\\,\\% & ")
                            .append(money(t.player().marketValue())).append(" & ")
                            .append(t.valueRatio() == null ? "--" : n1(t.valueRatio()) + "$\\times$").append("\\\\ \\hline\n");
                }
                tex.append("\\end{tabularx}}\\par\n");
            }
        }

        // Methodology as four friendly cards instead of one dense paragraph.
        tex.append("\\shneed{64mm}\n");
        tex.append("\\shhead{MÉTHODE}{Comment lire ces chiffres}\n");
        tex.append("\\begin{tabularx}{\\linewidth}{@{}X@{\\hspace{3mm}}X@{}}\n");
        tex.append("\\shcallout{soft}{line}{{\\color{blue}\\bfseries Rangs}\\par\\vspace{1mm}{\\small Position milieu parmi les joueurs du même poste (450 minutes minimum), toutes ligues confondues.}} &\n");
        tex.append("\\shcallout{soft}{line}{{\\color{blue}\\bfseries Jumeau statistique}\\par\\vspace{1mm}{\\small Profils par 90 les plus proches, en pénalisant d'abord les écarts là où le joueur est fort.}}\\\\[3mm]\n");
        tex.append("\\shcallout{soft}{line}{{\\color{accentdark}\\bfseries Valeur}\\par\\vspace{1mm}{\\small Estimation présentée en fourchette (divisée par 2 à multipliée par 2), sans salaire, blessures ni concurrence entre clubs.}} &\n");
        tex.append("\\shcallout{soft}{line}{{\\color{accentdark}\\bfseries Sources}\\par\\vspace{1mm}{\\small Statistiques FBref saison "
                + esc(in.seasonLabel()) + " ; valeurs de marché Transfermarkt au 30 juin 2025 ; observations rédigées dans ScoutHub.}}\n");
        tex.append("\\end{tabularx}\\par\n");

        // Scouts' observations as light note cards.
        tex.append(in.observations().isEmpty() ? "\\shneed{34mm}\n" : "\\shneed{52mm}\n");
        tex.append("\\shhead{TERRAIN}{Vu au stade — observations des scouts}\n");
        if (in.observations().isEmpty()) {
            tex.append("\\shcallout{soft}{line}{{\\color{blue}\\bfseries Aucune observation pour l'instant}\\par\\vspace{1mm}"
                    + "{\\small Personne ne l'a encore observé : une note prise au stade avec l'application mobile arrivera ici.}}\n");
        } else {
            for (Observation o : in.observations()) {
                StringBuilder card = new StringBuilder();
                card.append("{\\bfseries ").append(esc(firstNonBlank(o.matchLabel(), o.place(), "Observation"))).append("}\\hfill")
                        .append("{\\scriptsize\\color{muted}le ").append(esc(DAY.format(o.seenAt()))).append(" \\textperiodcentered{} ")
                        .append(esc(orDash(o.author()))).append("}\\par\\vspace{1mm}\n");
                card.append("{\\small\\color{accentdark}\\bfseries ").append(esc(verdictLabel(o.verdict()))).append("}")
                        .append(markLine(o)).append("\\par");
                if (o.note() != null && !o.note().isBlank()) {
                    card.append("\\vspace{1mm}{\\small ").append(esc(excerpt(o.note()))).append("}\\par");
                }
                tex.append("\\shcard{").append(card).append("}\\vspace{1.2mm}\n");
            }
        }

        tex.append(in.reports().isEmpty() ? "\\shneed{34mm}\n" : "\\shneed{50mm}\n");
        tex.append("\\shhead{ÉCRITS}{Rapports}\n");
        if (in.reports().isEmpty()) {
            tex.append("\\shcallout{soft}{line}{{\\color{blue}\\bfseries Aucun rapport écrit pour l'instant}\\par\\vspace{1mm}"
                    + "{\\small Personne n'a encore rédigé de compte rendu sur ce joueur.}}\n");
        } else {
            tex.append("\\shcard{\\renewcommand{\\arraystretch}{1.3}\n");
            tex.append("\\begin{tabularx}{\\linewidth}{@{}X L{40mm} R{14mm} R{24mm}@{}}\\hline\n");
            tex.append("\\rowcolor{soft}{\\color{muted}\\small\\bfseries Titre} & {\\color{muted}\\small\\bfseries Auteur} & {\\color{muted}\\small\\bfseries Extraits} & {\\color{muted}\\small\\bfseries Écrit le}\\\\ \\hline\n");
            for (ReportSummary r : in.reports()) {
                tex.append("{\\bfseries ").append(esc(r.title())).append("} & {\\small ").append(esc(orDash(r.authorEmail())))
                        .append("} & ").append(r.chunks()).append(" & {\\small ").append(esc(DAY.format(r.createdAt()))).append("}\\\\ \\hline\n");
            }
            tex.append("\\end{tabularx}}\\par\n");
        }

        PlayerDto p = in.player();
        tex.append("\\par\\vspace{3mm}{\\scriptsize\\color{muted}ScoutHub \\textperiodcentered{} estimation ")
                .append(esc(moneyRange(p))).append(" \\textperiodcentered{} valeur marché au 30 juin 2025 \\textperiodcentered{} statistiques saison ")
                .append(esc(in.seasonLabel())).append(" \\textperiodcentered{} généré le ").append(esc(in.generated().format(DAY))).append(".}\\par\n");
    }

    private static String shnote(String text) {
        return "{\\scriptsize\\color{muted}" + text + "}";
    }

    private static String roleWithCrest(String line, boolean crest) {
        return crest ? "\\shcrest{crest-target.png} " + esc(line) : esc(line);
    }

    /** One identity cell: muted label above, bold value below. */
    private static String fact(String label, String value) {
        return "{\\color{muted}\\small " + esc(label) + "}\\par{\\bfseries " + esc(value) + "}";
    }

    private static String markLine(Observation o) {
        List<String> marks = new ArrayList<>();
        addMark(marks, "Technique", o.technique());
        addMark(marks, "Vision", o.vision());
        addMark(marks, "Physique", o.physique());
        addMark(marks, "Mental", o.mental());
        addMark(marks, "Vitesse", o.speed());
        String line = marks.isEmpty() ? "" : " \\textperiodcentered{} notes : " + String.join(", ", marks);
        if (o.average() != null) {
            line += " \\textperiodcentered{} moyenne " + n1(o.average()) + "/5";
        }
        return line;
    }

    private static void addMark(List<String> marks, String label, Integer value) {
        if (value != null) {
            marks.add(label + " " + value + "/5");
        }
    }

    private static String verdictLabel(Verdict verdict) {
        return switch (verdict) {
            case SIGN -> "À recruter";
            case FOLLOW -> "À revoir";
            case PASS -> "Non retenu";
        };
    }

    private static String foot(String foot) {
        if (foot == null) {
            return "Droit";
        }
        return switch (foot.toLowerCase(Locale.ROOT)) {
            case "left" -> "Gauche";
            case "both" -> "Les deux";
            default -> "Droit";
        };
    }

    private static String money(Long euros) {
        if (euros == null) {
            return "--";
        }
        if (euros >= 1_000_000) {
            return n1(euros / 1_000_000.0) + "\u00A0M€";
        }
        return num(euros) + "\u00A0€";
    }

    private static String moneyShort(Long euros) {
        if (euros == null) {
            return "--";
        }
        if (euros >= 1_000_000) {
            return n1(euros / 1_000_000.0) + "\u00A0M€";
        }
        if (euros >= 1_000) {
            return String.format(Locale.FRANCE, "%,d", Math.round(euros / 1_000.0)) + "\u00A0k€";
        }
        return num(euros) + "\u00A0€";
    }

    private static String rangeShort(PlayerDto p) {
        if (p.fairValue() == null) {
            return "--";
        }
        return moneyShort(Math.round(p.fairValue() / 2.0)) + "–" + moneyShort(Math.round(p.fairValue() * 2.0));
    }

    private static String moneyRange(PlayerDto p) {
        if (p.fairValue() == null) {
            return "--";
        }
        return money(Math.round(p.fairValue() / 2.0)) + " à " + money(Math.round(p.fairValue() * 2.0));
    }

    private static String season(String season) {
        return season == null ? "--" : season.replace('-', '–');
    }

    private static String barWidth(Integer percentile) {
        return percentile == null ? "0" : String.format(Locale.US, "%.1f", percentile * 0.44);
    }

    private static int strongCount(List<PerfRow> rows) {
        return (int) rows.stream().filter(r -> r.percentile() != null && r.percentile() >= 80).count();
    }

    private static String firstNonBlank(String a, String b, String c) {
        if (a != null && !a.isBlank()) {
            return a;
        }
        return b != null && !b.isBlank() ? b : c;
    }

    /** Splits "role · club · league" into the role/club line and the championship line. */
    private static String[] splitRole(String line) {
        String value = line == null ? "" : line;
        int separator = value.lastIndexOf(" · ");
        return separator < 0
                ? new String[]{value, ""}
                : new String[]{value.substring(0, separator), value.substring(separator + 3)};
    }

    private static String orDash(String value) {
        return value == null || value.isBlank() ? "--" : value;
    }

    private static String num(Number value) {
        return value == null ? "--" : String.format(Locale.FRANCE, "%,d", value.longValue());
    }

    private static String n1(Double value) {
        return value == null ? "--" : n1(value.doubleValue());
    }

    private static String n1(double value) {
        return String.format(Locale.FRANCE, "%.1f", value);
    }

    private static String n2(double value) {
        return String.format(Locale.FRANCE, "%.2f", value);
    }

    private static String upper(String text) {
        return text == null ? "--" : text.toUpperCase(Locale.FRANCE);
    }

    private static String excerpt(String note) {
        String flat = note.replaceAll("\\s+", " ").trim();
        return flat.length() > 320 ? flat.substring(0, 320) + "…" : flat;
    }

    /** pdflatex with inputenc cannot typeset narrow no-break spaces and typographic ellipses. */
    private static String printable(String tex) {
        return tex.replace("\u202F", "\\,").replace("\u00A0", "~").replace("…", "\\ldots{}");
    }

    /** LaTeX specials are escaped in order so a backslash never doubles. */
    static String esc(String text) {
        if (text == null) {
            return "--";
        }
        return text.replace("\\", "\\textbackslash{}")
                .replace("&", "\\&").replace("%", "\\%").replace("$", "\\$").replace("#", "\\#")
                .replace("_", "\\_").replace("~", "\\textasciitilde{}").replace("^", "\\textasciicircum{}");
    }
}
