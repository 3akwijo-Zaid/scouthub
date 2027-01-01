import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/ball.dart';
import '../../shared/cut_out.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import 'offline.dart';

class _Summary {
  const _Summary({this.lineups = const [], this.stats = const [], this.events = const [], this.venueName, this.venueCity, this.attendance});
  final List<_Lineup> lineups;
  final List<_Stat> stats;
  final List<_Event> events;
  final String? venueName, venueCity;
  final int? attendance;

  factory _Summary.fromJson(Json j) {
    List<T> list<T>(String key, T Function(Json) make) => [for (final e in j[key] as List? ?? const []) make(e as Json)];
    final v = j['venue'] as Json?;
    return _Summary(
      lineups: list('lineups', _Lineup.fromJson),
      stats: list('stats', _Stat.fromJson),
      events: list('events', _Event.fromJson),
      venueName: v?['name'] as String?,
      venueCity: v?['city'] as String?,
      attendance: (v?['attendance'] as num?)?.toInt(),
    );
  }
}

class _Lineup {
  const _Lineup({required this.side, required this.teamName, required this.teamId, this.formation, this.startXI = const [], this.substitutes = const []});
  final String side, teamName;
  final int? teamId;
  final String? formation;
  final List<_Slot> startXI, substitutes;
  factory _Lineup.fromJson(Json j) {
    final t = j['team'] as Json? ?? const {};
    List<_Slot> slots(String key) => [for (final e in j[key] as List? ?? const []) _Slot.fromJson(e as Json)];
    return _Lineup(side: j['homeAway'] as String? ?? '', teamName: (t['name'] ?? t['shortDisplayName'] ?? '') as String, teamId: (t['id'] as num?)?.toInt(), formation: j['formation'] as String?, startXI: slots('startXI'), substitutes: slots('substitutes'));
  }
}

class _Slot {
  const _Slot({required this.name, this.id, this.internalId, this.jersey, this.pos});
  final String name;
  final int? id, internalId;
  final String? jersey, pos;
  factory _Slot.fromJson(Json j) {
    final p = j['player'] as Json? ?? const {};
    return _Slot(name: (p['name'] ?? '') as String, id: (p['id'] as num?)?.toInt(), internalId: (p['internalId'] as num?)?.toInt(), jersey: (p['jersey'] as String?)?.trim(), pos: (p['pos'] as String?)?.trim());
  }
}

class _Stat {
  const _Stat({required this.name, required this.home, required this.away});
  final String name, home, away;
  factory _Stat.fromJson(Json j) => _Stat(name: (j['name'] ?? '') as String, home: '${j['home'] ?? ''}', away: '${j['away'] ?? ''}');
}

class _Event {
  const _Event({required this.clock, required this.kind, required this.side, this.text, this.player, this.playerId, this.playerIn, this.playerInId, this.playerOut, this.playerOutId, this.homeScore, this.awayScore, this.scoringPlay = false, this.yellowCard = false, this.redCard = false, this.ownGoal = false, this.substitution = false});
  final String clock, kind, side;
  final String? text, player, playerIn, playerOut;
  final int? playerId, playerInId, playerOutId, homeScore, awayScore;
  final bool scoringPlay, yellowCard, redCard, ownGoal, substitution;
  factory _Event.fromJson(Json j) => _Event(
    clock: (j['clock'] ?? '') as String, kind: (j['kind'] ?? '') as String, side: (j['side'] ?? '') as String,
    text: j['text'] as String?, player: j['player'] as String?, playerId: (j['playerId'] as num?)?.toInt(),
    playerIn: j['playerIn'] as String?, playerInId: (j['playerInId'] as num?)?.toInt(),
    playerOut: j['playerOut'] as String?, playerOutId: (j['playerOutId'] as num?)?.toInt(),
    homeScore: (j['homeScore'] as num?)?.toInt(), awayScore: (j['awayScore'] as num?)?.toInt(),
    scoringPlay: j['scoringPlay'] == true, yellowCard: j['yellowCard'] == true, redCard: j['redCard'] == true, ownGoal: j['ownGoal'] == true, substitution: j['substitution'] == true,
  );
}

class _Data {
  const _Data(this.match, this.summary);
  final MatchInfo match;
  final _Summary? summary;
}

class MatchPage extends StatefulWidget {
  const MatchPage({super.key, required this.id});
  final int id;
  @override
  State<MatchPage> createState() => _MatchPageState();
}

class _MatchPageState extends State<MatchPage> {
  Future<_Data> _load() async {
    final api = Services.of(context).api;
    MatchInfo match;
    try {
      match = MatchInfo.fromJson(await api.kept<Json>('/matches/${widget.id}'));
    } on ApiError {
      final cached = await OfflineMatches.matchDetail(widget.id);
      if (cached == null) rethrow;
      match = MatchInfo.fromJson(cached);
    }
    _Summary? summary;
    try {
      final raw = await api.kept<dynamic>('/matches/${widget.id}/lineups');
      if (raw is Map) summary = _Summary.fromJson(raw.cast<String, dynamic>());
    } catch (_) {
      final cached = await OfflineMatches.lineup(widget.id);
      if (cached != null) summary = _Summary.fromJson(cached);
    }
    return _Data(match, summary);
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    bottom: false,
    child: Loader<_Data>(load: _load, builder: (context, data, reload) => _Body(data: data, reload: reload)),
  );
}

class _Body extends StatefulWidget {
  const _Body({required this.data, required this.reload});
  final _Data data;
  final Future<void> Function() reload;
  @override
  State<_Body> createState() => _BodyState();
}

class _BodyState extends State<_Body> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final m = widget.data.match;
    final s = widget.data.summary;
    final over = m.played;
    final goals = m.events.where((e) => e.kind == 'GOAL').toList();
    final homeGoals = goals.where((e) => e.clubId == m.homeId).toList();
    final awayGoals = goals.where((e) => e.clubId == m.awayId).toList();
    final timeline = s?.events ?? const <_Event>[];
    final local = m.events;
    const tabs = ['Résumé', 'Temps forts', 'Compos', 'Stats'];

    return RefreshIndicator(
      onRefresh: widget.reload,
      color: Night.accent,
      backgroundColor: Night.raised,
      child: ListView(
        padding: EdgeInsets.fromLTRB(16, 8, 16, 28 + MediaQuery.paddingOf(context).bottom),
        children: [
          Align(
            alignment: Alignment.centerLeft,
            child: IconButton(
              onPressed: () => context.canPop() ? context.pop() : context.go('/matchs'),
              icon: const Icon(Icons.arrow_back_rounded, color: Night.fg),
              style: IconButton.styleFrom(backgroundColor: Night.raised, minimumSize: const Size(44, 44)),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            [f.league(m.league ?? ''), if (m.day.year > 2000) f.nearDay(m.day), if (m.kickoff != null) 'à ${f.hour(m.kickoff!)}'].where((e) => e.isNotEmpty).join(' · '),
            style: type(12.5, color: Night.muted, weight: 600),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.fromLTRB(14, 18, 14, 16),
            decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(24)),
            child: Column(children: [
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(child: _team(context, m.homeId, m.home)),
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Column(children: [
                    Text(over ? '${m.homeGoals} – ${m.awayGoals}' : (m.kickoff == null ? 'vs' : f.hour(m.kickoff!)), style: display(over ? 42 : 28, width: 110)),
                    const SizedBox(height: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(color: Night.bg.withValues(alpha: 0.35), borderRadius: BorderRadius.circular(999)),
                      child: Text(over ? 'Terminé' : 'À venir', style: type(11.5, color: Night.muted, weight: 700)),
                    ),
                  ]),
                ),
                Expanded(child: _team(context, m.awayId, m.away)),
              ]),
              if (homeGoals.isNotEmpty || awayGoals.isNotEmpty) ...[
                const SizedBox(height: 14),
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(child: _goalList(context, homeGoals, alignRight: true)),
                  const SizedBox(width: 18),
                  Expanded(child: _goalList(context, awayGoals, alignRight: false)),
                ]),
              ],
            ]),
          ),
          if (s?.venueName != null) Padding(
            padding: const EdgeInsets.only(top: 12, left: 4, right: 4),
            child: Text(
              [s!.venueName!, if (s.venueCity != null) s.venueCity!, if (s.attendance != null) '${s.attendance} spectateurs'].join(' · '),
              style: type(12.5, color: Night.muted),
              textAlign: TextAlign.center,
            ),
          ),
          const SizedBox(height: 16),
          _Tabs(tabs: tabs, selected: _tab, onSelect: (i) => setState(() => _tab = i)),
          const SizedBox(height: 16),
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 180),
            child: KeyedSubtree(
              key: ValueKey(_tab),
              child: switch (_tab) {
                0 => _ResumeTab(match: m, summary: s),
                1 => _EventsTab(match: m, timeline: timeline, local: local),
                2 => _LineupsTab(summary: s),
                _ => _StatsTab(summary: s),
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _team(BuildContext context, int id, String name) => InkWell(
    borderRadius: BorderRadius.circular(16),
    onTap: () => context.push('/clubs/$id?nom=${Uri.encodeQueryComponent(name)}'),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
      child: Column(children: [
        Crest(clubId: id, name: f.club(name), size: 54),
        const SizedBox(height: 10),
        Text(f.club(name), textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(15, weight: 800, height: 1.2)),
      ]),
    ),
  );

  Widget _goalList(BuildContext context, List<MatchEvent> goals, {required bool alignRight}) => Column(
    crossAxisAlignment: alignRight ? CrossAxisAlignment.end : CrossAxisAlignment.start,
    children: [
      for (final g in goals)
        GestureDetector(
          onTap: () => context.push('/joueurs/${g.playerId}'),
          child: Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Text('${g.name.split(' ').last} ${g.minute}’', textAlign: alignRight ? TextAlign.right : TextAlign.left, style: type(12.5, color: Night.muted, weight: 600)),
          ),
        ),
    ],
  );
}

class _Tabs extends StatelessWidget {
  const _Tabs({required this.tabs, required this.selected, required this.onSelect});
  final List<String> tabs;
  final int selected;
  final ValueChanged<int> onSelect;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(4),
    decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(16)),
    child: Row(children: [
      for (var i = 0; i < tabs.length; i++)
        Expanded(child: GestureDetector(
          onTap: () => onSelect(i),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 160),
            padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
            decoration: BoxDecoration(color: selected == i ? Night.bg : Colors.transparent, borderRadius: BorderRadius.circular(12)),
            child: Text(tabs[i], textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(12.5, weight: 800, color: selected == i ? Night.fg : Night.muted)),
          ),
        )),
    ]),
  );
}

class _ResumeTab extends StatelessWidget {
  const _ResumeTab({required this.match, required this.summary});
  final MatchInfo match;
  final _Summary? summary;

  @override
  Widget build(BuildContext context) {
    final m = match;
    final s = summary;
    final over = m.played;
    final localGoals = m.events.where((e) => e.kind == 'GOAL').length;
    final goals = s?.events.where((e) => e.scoringPlay).length ?? localGoals;
    final totalShots = _statValue(s, 'Total Shots');
    final possessionHome = _statValue(s, 'Possession');
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        Expanded(child: _metric('Score', over ? '${m.homeGoals} – ${m.awayGoals}' : 'À venir')),
        const SizedBox(width: 10),
        Expanded(child: _metric('Buts', '$goals')),
      ]),
      const SizedBox(height: 10),
      Row(children: [
        Expanded(child: _metric('Tirs', totalShots ?? '—')),
        const SizedBox(width: 10),
        Expanded(child: _metric('Possession', possessionHome != null ? '$possessionHome%' : '—')),
      ]),
      const SizedBox(height: 18),
      Text('Infos match', style: type(15, weight: 800)),
      const SizedBox(height: 10),
      _infoCard([
        _Info('Compétition', f.league(m.league ?? '')),
        _Info('Date', m.day.year > 2000 ? f.nearDay(m.day) : 'À confirmer'),
        _Info('Coup d’envoi', m.kickoff == null ? 'À confirmer' : f.hour(m.kickoff!)),
        _Info('Statut', over ? 'Terminé' : 'À venir'),
        if (s?.venueName != null) _Info('Stade', s!.venueName!),
        if (s?.venueCity != null) _Info('Ville', s!.venueCity!),
        if (s?.attendance != null) _Info('Affluence', '${s!.attendance}'),
      ]),
    ]);
  }

  static String? _statValue(_Summary? s, String name) {
    if (s == null) return null;
    for (final st in s.stats) {
      if (st.name.toLowerCase() == name.toLowerCase()) return st.home;
    }
    return null;
  }
}

class _metric extends StatelessWidget {
  const _metric(this.label, this.value);
  final String label, value;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(18)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(label, style: type(12, color: Night.muted, weight: 700)),
      const SizedBox(height: 8),
      Text(value, style: display(30, width: 110)),
    ]),
  );
}

class _Info {
  const _Info(this.label, this.value);
  final String label, value;
}

Widget _infoCard(List<_Info> items) => Container(
  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
  decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(18)),
  child: Column(children: [
    for (var i = 0; i < items.length; i++) ...[
      Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(children: [
          Expanded(child: Text(items[i].label, style: type(14, color: Night.muted))),
          const SizedBox(width: 12),
          Flexible(child: Text(items[i].value, textAlign: TextAlign.right, style: type(14, weight: 650))),
        ]),
      ),
      if (i != items.length - 1) Container(height: 1, color: Night.line.withValues(alpha: 0.10)),
    ],
  ]),
);

class _EventsTab extends StatelessWidget {
  const _EventsTab({required this.match, required this.timeline, required this.local});
  final MatchInfo match;
  final List<_Event> timeline;
  final List<MatchEvent> local;

  @override
  Widget build(BuildContext context) {
    final events = timeline.isNotEmpty
        ? timeline
        : [
            for (final e in local)
              _Event(
                clock: "${e.minute}'",
                kind: e.kind == 'GOAL' ? 'But' : e.kind == 'YELLOW' ? 'Carton jaune' : 'Carton rouge',
                side: e.clubId == match.homeId ? 'home' : e.clubId == match.awayId ? 'away' : '',
                player: e.name,
                playerId: e.playerId,
                scoringPlay: e.kind == 'GOAL',
                yellowCard: e.kind == 'YELLOW',
                redCard: e.kind == 'RED',
              ),
          ];
    if (events.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 28),
        child: Center(child: Text(match.played ? 'Aucun événement majeur disponible.' : 'Les événements apparaîtront ici après le match.', style: type(15, color: Night.muted), textAlign: TextAlign.center)),
      );
    }
    return Column(children: [
      for (final e in events) Padding(padding: const EdgeInsets.only(bottom: 10), child: _EventCard(event: e, match: match)),
    ]);
  }
}

class _EventCard extends StatelessWidget {
  const _EventCard({required this.event, required this.match});
  final _Event event;
  final MatchInfo match;

  @override
  Widget build(BuildContext context) {
    final e = event;
    final isHome = e.side == 'home';
    final teamName = isHome ? f.club(match.home) : e.side == 'away' ? f.club(match.away) : '';
    final tone = e.redCard
        ? const Color(0xFFEF4444)
        : e.yellowCard
            ? const Color(0xFFFACC15)
            : e.scoringPlay
                ? Night.accent
                : const Color(0xFF8FB0F5);

    final icon = e.scoringPlay
        ? const BallIcon(size: 18)
        : e.redCard || e.yellowCard
            ? Container(width: 12, height: 16, decoration: BoxDecoration(color: tone, borderRadius: BorderRadius.circular(2)))
            : Icon(e.substitution ? Icons.swap_horiz_rounded : Icons.sports, size: 18, color: tone);

    final title = e.scoringPlay
        ? (e.ownGoal ? 'But contre son camp' : 'But')
        : e.redCard
            ? 'Carton rouge'
            : e.yellowCard
                ? 'Carton jaune'
                : e.substitution
                    ? 'Changement'
                    : e.kind;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(18)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Container(
          width: 42,
          height: 42,
          decoration: BoxDecoration(color: tone.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(14)),
          child: Center(child: icon),
        ),
        const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Text(e.clock.isEmpty ? "—" : e.clock, style: type(12.5, weight: 800, color: tone)),
            if (teamName.isNotEmpty) ...[
              const SizedBox(width: 8),
              Expanded(child: Text(teamName, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(12, color: Night.muted))),
            ],
            if (e.scoringPlay && e.homeScore != null && e.awayScore != null)
              Text('${e.homeScore}-${e.awayScore}', style: type(13, weight: 900)),
          ]),
          const SizedBox(height: 4),
          Text(title, style: type(12, color: Night.muted, weight: 700)),
          const SizedBox(height: 6),
          if (e.substitution) ...[
            _person(context, name: e.playerIn, id: e.playerInId, leading: 'Entre : ', strong: true),
            const SizedBox(height: 4),
            _person(context, name: e.playerOut, id: e.playerOutId, leading: 'Sort : ', muted: true),
          ] else
            _person(context, name: e.player ?? e.text, id: e.playerId, strong: true, suffix: e.ownGoal ? ' (CSC)' : null),
          if (!e.substitution && e.text != null && e.text!.trim().isNotEmpty && e.text!.trim() != (e.player ?? '').trim())
            Padding(padding: const EdgeInsets.only(top: 4), child: Text(e.text!, style: type(12.5, color: Night.muted, height: 1.35))),
        ])),
        const SizedBox(width: 8),
        if (isHome)
          const Icon(Icons.circle, size: 8, color: Night.fg)
        else if (e.side == 'away')
          const Icon(Icons.circle_outlined, size: 8, color: Night.muted),
      ]),
    );
  }

  Widget _person(BuildContext context, {String? name, int? id, String leading = '', bool strong = false, bool muted = false, String? suffix}) {
    final label = '$leading${(name == null || name.isEmpty) ? 'Joueur' : name}${suffix ?? ''}';
    final style = type(14.5, weight: strong ? 800 : 600, color: muted ? Night.muted : Night.fg, height: 1.25);
    if (id == null) return Text(label, style: style);
    return GestureDetector(onTap: () => context.push('/joueurs/$id'), child: Text(label, style: style));
  }
}

class _LineupsTab extends StatelessWidget {
  const _LineupsTab({required this.summary});
  final _Summary? summary;

  @override
  Widget build(BuildContext context) {
    final teams = summary?.lineups ?? const <_Lineup>[];
    if (teams.isEmpty) {
      return Padding(padding: const EdgeInsets.symmetric(vertical: 28), child: Center(child: Text('Compositions indisponibles pour ce match.', style: type(15, color: Night.muted), textAlign: TextAlign.center)));
    }
    return Column(children: [
      for (final t in teams) Padding(padding: const EdgeInsets.only(bottom: 14), child: _TeamLineup(team: t)),
    ]);
  }
}

class _TeamLineup extends StatelessWidget {
  const _TeamLineup({required this.team});
  final _Lineup team;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(20)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          if (team.teamId != null) Crest(clubId: team.teamId!, name: team.teamName, size: 34) else const SizedBox(width: 34, height: 34),
          const SizedBox(width: 10),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(team.teamName, style: type(17, weight: 850)),
            if (team.formation != null) Text('Formation ${team.formation}', style: type(12.5, color: Night.muted)),
          ])),
        ]),
        const SizedBox(height: 14),
        Text('Titulaires', style: type(12, color: Night.muted, weight: 800)),
        const SizedBox(height: 8),
        for (final p in team.startXI) _PlayerRow(slot: p),
        if (team.substitutes.isNotEmpty) ...[
          const SizedBox(height: 12),
          Text('Remplaçants', style: type(12, color: Night.muted, weight: 800)),
          const SizedBox(height: 8),
          for (final p in team.substitutes) _PlayerRow(slot: p, muted: true),
        ],
      ]),
    );
  }
}

class _PlayerRow extends StatelessWidget {
  const _PlayerRow({required this.slot, this.muted = false});
  final _Slot slot;
  final bool muted;

  @override
  Widget build(BuildContext context) {
    final row = Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
      decoration: BoxDecoration(color: Night.bg.withValues(alpha: muted ? 0.25 : 0.45), borderRadius: BorderRadius.circular(14)),
      child: Row(children: [
        SizedBox(
          width: 28,
          child: Text(slot.jersey?.isNotEmpty == true ? slot.jersey! : '—', style: type(12.5, weight: 800, color: Night.muted)),
        ),
        if (slot.internalId != null) ...[
          Avatar(face: (id: slot.internalId, name: slot.name), size: 30),
          const SizedBox(width: 10),
        ] else
          const SizedBox(width: 40),
        Expanded(child: Text(slot.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(14.5, weight: 750, color: muted ? Night.muted : Night.fg))),
        if (slot.pos != null && slot.pos!.isNotEmpty)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(999)),
            child: Text(slot.pos!, style: type(10.5, color: Night.muted, weight: 700)),
          ),
        if (slot.internalId != null) ...[
          const SizedBox(width: 6),
          const Icon(Icons.chevron_right_rounded, size: 18, color: Night.muted),
        ],
      ]),
    );
    if (slot.internalId == null) return row;
    return InkWell(borderRadius: BorderRadius.circular(14), onTap: () => context.push('/joueurs/${slot.internalId}'), child: row);
  }
}

class _StatsTab extends StatelessWidget {
  const _StatsTab({required this.summary});
  final _Summary? summary;

  @override
  Widget build(BuildContext context) {
    final stats = summary?.stats ?? const <_Stat>[];
    if (stats.isEmpty) {
      return Padding(padding: const EdgeInsets.symmetric(vertical: 28), child: Center(child: Text('Statistiques indisponibles pour ce match.', style: type(15, color: Night.muted), textAlign: TextAlign.center)));
    }
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(20)),
      child: Column(children: [
        for (var i = 0; i < stats.length; i++) ...[
          _StatRow(stat: stats[i]),
          if (i != stats.length - 1) const SizedBox(height: 14),
        ],
      ]),
    );
  }
}

class _StatRow extends StatelessWidget {
  const _StatRow({required this.stat});
  final _Stat stat;

  double _parse(String v) {
    final m = RegExp(r'[\d.]+').firstMatch(v.replaceAll(',', '.'));
    return double.tryParse(m?.group(0) ?? '') ?? 0;
  }

  @override
  Widget build(BuildContext context) {
    final home = _parse(stat.home);
    final away = _parse(stat.away);
    final total = home + away;
    final homeRatio = total == 0 ? 0.5 : (home / total).clamp(0.0, 1.0);
    final awayRatio = 1 - homeRatio;
    final homeWins = home > away;
    final awayWins = away > home;
    return Column(children: [
      Row(children: [
        SizedBox(width: 44, child: Text(stat.home, style: type(14, weight: 800, color: homeWins ? Night.fg : Night.muted))),
        Expanded(child: Text(stat.name, textAlign: TextAlign.center, style: type(13, color: Night.muted, weight: 600))),
        SizedBox(width: 44, child: Text(stat.away, textAlign: TextAlign.right, style: type(14, weight: 800, color: awayWins ? Night.fg : Night.muted))),
      ]),
      const SizedBox(height: 8),
      Row(children: [
        Expanded(child: _bar(homeRatio, alignRight: true, active: homeWins)),
        const SizedBox(width: 8),
        Expanded(child: _bar(awayRatio, alignRight: false, active: awayWins)),
      ]),
    ]);
  }

  Widget _bar(double value, {required bool alignRight, required bool active}) => Container(
    height: 7,
    decoration: BoxDecoration(color: Night.bg.withValues(alpha: 0.55), borderRadius: BorderRadius.circular(999)),
    alignment: alignRight ? Alignment.centerRight : Alignment.centerLeft,
    child: FractionallySizedBox(
      widthFactor: value.clamp(0.0, 1.0),
      child: Container(decoration: BoxDecoration(color: active ? Night.accent : Night.line.withValues(alpha: 0.55), borderRadius: BorderRadius.circular(999))),
    ),
  );
}
