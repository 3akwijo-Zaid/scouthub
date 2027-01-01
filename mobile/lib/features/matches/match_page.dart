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
    clock: (j['clock'] ?? '') as String,
    kind: (j['kind'] ?? '') as String,
    side: (j['side'] ?? '') as String,
    text: j['text'] as String?,
    player: j['player'] as String?,
    playerId: (j['playerId'] as num?)?.toInt(),
    playerIn: j['playerIn'] as String?,
    playerInId: (j['playerInId'] as num?)?.toInt(),
    playerOut: j['playerOut'] as String?,
    playerOutId: (j['playerOutId'] as num?)?.toInt(),
    homeScore: (j['homeScore'] as num?)?.toInt(),
    awayScore: (j['awayScore'] as num?)?.toInt(),
    scoringPlay: j['scoringPlay'] == true,
    yellowCard: j['yellowCard'] == true,
    redCard: j['redCard'] == true,
    ownGoal: j['ownGoal'] == true,
    substitution: j['substitution'] == true,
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
    child: Loader<_Data>(
      load: _load,
      builder: (context, data, reload) => _Body(data: data, reload: reload),
    ),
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
    const tabs = ['Résumé', 'Temps forts', 'Compositions', 'Stats'];

    return RefreshIndicator(
      onRefresh: widget.reload, color: Night.accent, backgroundColor: Night.raised,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
        children: [
          Align(
            alignment: Alignment.centerLeft,
            child: IconButton(
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints(minWidth: 40, minHeight: 40),
              tooltip: 'Retour',
              onPressed: () => context.canPop() ? context.pop() : context.go('/matchs'),
              icon: const Icon(Icons.arrow_back_rounded, color: Night.fg),
            ),
          ),
          Text('${f.league(m.league ?? '')}${m.day.year > 2000 ? ' · ${f.nearDay(m.day)}' : ''}${m.kickoff != null ? ' à ${f.hour(m.kickoff!)}' : ''}', style: type(13, color: Night.muted)),
          const SizedBox(height: 14),
          Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
            Expanded(child: _team(context, m.homeId, m.home, TextAlign.center)),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: Column(children: [
                Text(over ? '${m.homeGoals} – ${m.awayGoals}' : m.kickoff == null ? 'vs' : f.hour(m.kickoff!), style: display(over ? 44 : 28, width: 120)),
                const SizedBox(height: 4),
                Text(over ? 'Terminé' : 'À venir', style: type(12, color: Night.muted, weight: 700)),
              ]),
            ),
            Expanded(child: _team(context, m.awayId, m.away, TextAlign.center)),
          ]),
          if (homeGoals.isNotEmpty || awayGoals.isNotEmpty) Padding(
            padding: const EdgeInsets.only(top: 14),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(child: _goalList(context, homeGoals, alignRight: true)),
              const SizedBox(width: 24),
              Expanded(child: _goalList(context, awayGoals, alignRight: false)),
            ]),
          ),
          if (s?.venueName != null) Padding(
            padding: const EdgeInsets.only(top: 14),
            child: Text('${s!.venueName}${s.venueCity != null ? ', ${s.venueCity}' : ''}${s.attendance != null ? ' · ${s.attendance} spectateurs' : ''}', style: type(12.5, color: Night.muted)),
          ),
          const SizedBox(height: 16),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(children: [
              for (int i = 0; i < tabs.length; i++) Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text(tabs[i]),
                  selected: _tab == i,
                  onSelected: (_) => setState(() => _tab = i),
                  selectedColor: Night.accent,
                  backgroundColor: Night.raised,
                  labelStyle: TextStyle(color: _tab == i ? Night.bg : Night.muted, fontWeight: FontWeight.w900),
                  side: BorderSide(color: _tab == i ? Night.accent : Night.line.withValues(alpha: 0.18)),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                  showCheckmark: false,
                ),
              ),
            ]),
          ),
          const SizedBox(height: 16),
          if (_tab == 0) _ResumeTab(match: m, summary: s),
          if (_tab == 1) _EventsTab(match: m, summary: s, timeline: timeline, local: local),
          if (_tab == 2) _LineupsTab(summary: s),
          if (_tab == 3) _StatsTab(summary: s),
        ],
      ),
    );
  }

  Widget _team(BuildContext context, int id, String name, TextAlign align) => GestureDetector(
    onTap: () => context.push('/clubs/$id?nom=${Uri.encodeQueryComponent(name)}'),
    child: Column(children: [
      Crest(clubId: id, name: f.club(name), size: 56),
      const SizedBox(height: 10),
      Text(f.club(name), textAlign: align, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(16, weight: 800, height: 1.15)),
    ]),
  );

  Widget _goalList(BuildContext context, List<MatchEvent> goals, {required bool alignRight}) => Column(
    crossAxisAlignment: alignRight ? CrossAxisAlignment.end : CrossAxisAlignment.start,
    children: [
      for (final g in goals)
        GestureDetector(
          onTap: () => context.push('/joueurs/${g.playerId}'),
          child: Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Text('${g.name.split(' ').last} ${g.minute}’', textAlign: alignRight ? TextAlign.right : TextAlign.left, style: type(12.5, color: Night.muted, weight: 600)),
          ),
        ),
    ],
  );
}

class _ResumeTab extends StatelessWidget {
  const _ResumeTab({required this.match, required this.summary});
  final MatchInfo match;
  final _Summary? summary;

  @override
  Widget build(BuildContext context) {
    final m = match;
    final over = m.played;
    final goals = m.events.where((e) => e.kind == 'GOAL').toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        Expanded(child: _ScorePill(label: f.club(m.home), value: over ? '${m.homeGoals}' : '-')),
        const SizedBox(width: 10),
        Expanded(child: _ScorePill(label: f.club(m.away), value: over ? '${m.awayGoals}' : '-')),
      ]),
      if (goals.isNotEmpty) ...[
        const SizedBox(height: 22),
        const _SectionLabel('Buteurs'),
        const SizedBox(height: 10),
        for (final e in goals)
          GestureDetector(
            onTap: () => context.push('/joueurs/${e.playerId}'),
            child: Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(
                color: Night.raised,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: Night.accent.withValues(alpha: 0.18)),
              ),
              child: Row(children: [
                Container(width: 30, height: 30, decoration: BoxDecoration(color: Night.accent.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(9)), child: const Center(child: BallIcon(size: 15))),
                const SizedBox(width: 12),
                Expanded(child: Text(e.name, style: type(15, weight: 800))),
                Text("${e.minute}'", style: display(18, width: 110, color: Night.accent)),
              ]),
            ),
          ),
      ],
      const SizedBox(height: 22),
      const _SectionLabel('Infos match'),
      const SizedBox(height: 10),
      Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(16), border: Border.all(color: Night.line.withValues(alpha: 0.14))),
        child: Column(children: [
          _InfoRow('Championnat', f.league(m.league ?? '')),
          if (summary?.venueName != null) _InfoRow('Stade', '${summary!.venueName}${summary!.venueCity != null ? ', ${summary!.venueCity}' : ''}'),
          if (summary?.attendance != null) _InfoRow('Affluence', '${summary!.attendance}'),
          _InfoRow('Date', f.nearDay(m.day)),
          _InfoRow('Statut', over ? 'Terminé' : 'À venir'),
        ]),
      ),
    ]);
  }
}

class _ScorePill extends StatelessWidget {
  const _ScorePill({required this.label, required this.value});
  final String label, value;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(16), border: Border.all(color: Night.line.withValues(alpha: 0.2))),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(label.toUpperCase(), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(10.5, color: Night.muted, weight: 700)),
      const SizedBox(height: 6),
      Text(value, style: display(40, width: 120)),
    ]),
  );
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Text(text.toUpperCase(), style: type(11, color: Night.muted, weight: 800));
}

class _InfoRow extends StatelessWidget {
  const _InfoRow(this.label, this.value);
  final String label, value;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: Row(children: [
      Expanded(child: Text(label, style: type(14, color: Night.muted))),
      const SizedBox(width: 12),
      Flexible(child: Text(value, textAlign: TextAlign.right, style: type(14, weight: 650))),
    ]),
  );
}

class _EventsTab extends StatelessWidget {
  const _EventsTab({required this.match, required this.summary, required this.timeline, required this.local});
  final MatchInfo match;
  final _Summary? summary;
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
      return Padding(padding: const EdgeInsets.symmetric(vertical: 24), child: Center(child: Text(match.played ? 'Aucun événement majeur disponible.' : 'Les événements apparaîtront ici après le match.', style: type(15, color: Night.muted), textAlign: TextAlign.center)));
    }
    return Column(children: [
      for (int i = 0; i < events.length; i++) ...[
        _EventCard(event: events[i]),
        if (i != events.length - 1) const SizedBox(height: 12),
      ],
    ]);
  }
}

class _EventCard extends StatelessWidget {
  const _EventCard({required this.event});
  final _Event event;

  @override
  Widget build(BuildContext context) {
    final e = event;
    final left = e.side == 'home';
    final card = _card(context, e, left);
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Expanded(child: left ? card : const SizedBox()),
      SizedBox(width: 58, child: Column(children: [
        const SizedBox(height: 8),
        Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5), decoration: BoxDecoration(color: e.scoringPlay ? Night.accent.withValues(alpha: 0.16) : Night.raised, borderRadius: BorderRadius.circular(999), border: Border.all(color: e.scoringPlay ? Night.accent.withValues(alpha: 0.35) : Night.line.withValues(alpha: 0.18))), child: Text(e.clock, textAlign: TextAlign.center, style: type(11, weight: 900, color: e.scoringPlay ? Night.accent : Night.muted))),
        if (e.scoringPlay && e.homeScore != null && e.awayScore != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${e.homeScore}–${e.awayScore}', style: type(12, color: Night.fg, weight: 900))),
      ])),
      Expanded(child: !left ? card : const SizedBox()),
    ]);
  }

  Widget _card(BuildContext context, _Event e, bool left) {
    final tone = e.redCard
        ? const Color(0xFFEF4444)
        : e.yellowCard
            ? const Color(0xFFFACC15)
            : e.scoringPlay
                ? Night.accent
                : const Color(0xFF7DD3FC);
    final label = e.redCard ? 'CARTON ROUGE' : e.yellowCard ? 'CARTON JAUNE' : e.scoringPlay ? (e.ownGoal ? 'CSC' : 'BUT !') : e.substitution ? 'CHANGEMENT' : e.kind.toUpperCase();

    final avatar = _eventAvatar(context, e);
    final content = Expanded(child: Column(crossAxisAlignment: left ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
      Row(mainAxisSize: MainAxisSize.min, children: [
        if (!left) ...[_icon(e, tone), const SizedBox(width: 8)],
        Flexible(child: Text(label, style: type(10.5, weight: 900, color: tone))),
        if (left) ...[const SizedBox(width: 8), _icon(e, tone)],
      ]),
      const SizedBox(height: 8),
      if (e.substitution) ...[
        _personLine(context, name: e.playerIn, id: e.playerInId, left: left, prefix: 'IN  ', color: const Color(0xFF4ADE80)),
        const SizedBox(height: 4),
        _personLine(context, name: e.playerOut, id: e.playerOutId, left: left, prefix: 'OUT  ', color: const Color(0xFFF87171), muted: true),
      ] else
        _personLine(context, name: e.player, id: e.playerId, left: left, bold: true, suffix: e.ownGoal ? ' (CSC)' : null),
      if (e.text != null && e.text!.isNotEmpty) ...[
        const SizedBox(height: 8),
        Text(e.text!, textAlign: left ? TextAlign.right : TextAlign.left, maxLines: 3, overflow: TextOverflow.ellipsis, style: type(12, color: Night.muted, height: 1.45)),
      ],
    ]));

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Night.raised,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: tone.withValues(alpha: 0.22)),
        boxShadow: [BoxShadow(color: tone.withValues(alpha: 0.08), blurRadius: 18, offset: const Offset(0, 6))],
      ),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: left ? [content, const SizedBox(width: 10), avatar] : [avatar, const SizedBox(width: 10), content]),
    );
  }

  Widget _icon(_Event e, Color tone) {
    if (e.scoringPlay) return Container(width: 28, height: 28, decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(8)), child: const Center(child: BallIcon(size: 16)));
    if (e.redCard || e.yellowCard) return Container(width: 28, height: 28, decoration: BoxDecoration(color: tone.withValues(alpha: 0.18), borderRadius: BorderRadius.circular(8)), child: Center(child: Container(width: 10, height: 14, decoration: BoxDecoration(color: tone, borderRadius: BorderRadius.circular(2)))));
    if (e.substitution) return Container(width: 28, height: 28, decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(8)), child: const Icon(Icons.swap_horiz_rounded, size: 18, color: Night.fg));
    return Container(width: 28, height: 28, decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.06), borderRadius: BorderRadius.circular(8)), child: const Icon(Icons.circle, size: 8, color: Night.muted));
  }

  Widget _eventAvatar(BuildContext context, _Event e) {
    if (e.substitution) {
      return SizedBox(width: 64, height: 54, child: Stack(children: [
        Positioned(left: 0, top: 0, child: _face(context, e.playerInId, e.playerIn ?? '?', size: 44)),
        Positioned(right: 0, bottom: 0, child: Opacity(opacity: 0.55, child: _face(context, e.playerOutId, e.playerOut ?? '?', size: 38))),
      ]));
    }
    return _face(context, e.playerId, e.player ?? '?', size: 48);
  }

  Widget _face(BuildContext context, int? id, String name, {double size = 48}) {
    final child = ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: Container(
        width: size, height: size, color: Night.bg,
        child: CutOut(face: (id: id, name: name), size: size),
      ),
    );
    if (id == null) return child;
    return GestureDetector(onTap: () => context.push('/joueurs/$id'), child: child);
  }

  Widget _personLine(BuildContext context, {String? name, int? id, required bool left, String? prefix, String? suffix, Color? color, bool muted = false, bool bold = false}) {
    final text = Text.rich(TextSpan(children: [
      if (prefix != null) TextSpan(text: prefix, style: type(12, weight: 800, color: color ?? Night.muted)),
      TextSpan(text: (name ?? '?') + (suffix ?? ''), style: type(bold ? 16 : 14, weight: 800, color: muted ? Night.muted : Night.fg)),
    ]), textAlign: left ? TextAlign.right : TextAlign.left);
    if (id == null) return text;
    return GestureDetector(onTap: () => context.push('/joueurs/$id'), child: text);
  }
}

class _LineupsTab extends StatelessWidget {
  const _LineupsTab({required this.summary});
  final _Summary? summary;

  @override
  Widget build(BuildContext context) {
    final lineups = summary?.lineups ?? const <_Lineup>[];
    if (lineups.isEmpty) {
      return Padding(padding: const EdgeInsets.symmetric(vertical: 24), child: Center(child: Text('Compositions indisponibles pour ce match.', style: type(15, color: Night.muted), textAlign: TextAlign.center)));
    }
    final home = lineups.where((l) => l.side == 'home').toList();
    final away = lineups.where((l) => l.side == 'away').toList();
    final ordered = [...home, ...away];
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (final team in ordered) ...[
        Container(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
          decoration: BoxDecoration(color: Night.raised.withValues(alpha: 0.55), borderRadius: BorderRadius.circular(16), border: Border.all(color: Night.line.withValues(alpha: 0.12))),
          child: Row(children: [
            if (team.teamId != null) Crest(clubId: team.teamId!, name: team.teamName, size: 34),
            if (team.teamId != null) const SizedBox(width: 12),
            Expanded(child: Text(team.teamName, style: display(22))),
            if (team.formation != null && team.formation!.isNotEmpty)
              Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6), decoration: BoxDecoration(color: Night.accent.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(999)), child: Text(team.formation!, style: type(12, color: Night.accent, weight: 800))),
          ]),
        ),
        const SizedBox(height: 12),
        const _SectionLabel('Titulaires'),
        const SizedBox(height: 10),
        for (final p in team.startXI) _PlayerRow(slot: p),
        if (team.substitutes.isNotEmpty) ...[
          const SizedBox(height: 14),
          const _SectionLabel('Remplaçants'),
          const SizedBox(height: 8),
          for (final p in team.substitutes) _PlayerRow(slot: p, muted: true),
        ],
        const SizedBox(height: 22),
      ],
    ]);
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
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(color: muted ? Night.raised.withValues(alpha: 0.45) : Night.raised, borderRadius: BorderRadius.circular(14), border: Border.all(color: Night.line.withValues(alpha: 0.10))),
      child: Row(children: [
        SizedBox(width: 30, child: Text(slot.jersey?.isNotEmpty == true ? slot.jersey! : '–', style: type(13, color: Night.accent.withValues(alpha: 0.9), weight: 900))),
        ClipRRect(borderRadius: BorderRadius.circular(12), child: Container(width: 44, height: 44, color: Night.bg, child: CutOut(face: (id: slot.internalId, name: slot.name), size: 44))),
        const SizedBox(width: 12),
        Expanded(child: Text(slot.name, style: type(15, weight: 800, color: muted ? Night.muted : Night.fg))),
        if (slot.pos != null && slot.pos!.isNotEmpty)
          Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), decoration: BoxDecoration(color: Night.bg.withValues(alpha: 0.35), borderRadius: BorderRadius.circular(999)), child: Text(slot.pos!, style: type(11, color: Night.muted, weight: 700))),
        if (slot.internalId != null) const Padding(padding: EdgeInsets.only(left: 6), child: Icon(Icons.chevron_right_rounded, color: Night.muted, size: 18)),
      ]),
    );
    if (slot.internalId == null) return row;
    return GestureDetector(onTap: () => context.push('/joueurs/${slot.internalId}'), child: row);
  }
}

class _StatsTab extends StatelessWidget {
  const _StatsTab({required this.summary});
  final _Summary? summary;

  @override
  Widget build(BuildContext context) {
    final stats = summary?.stats ?? const <_Stat>[];
    if (stats.isEmpty) {
      return Padding(padding: const EdgeInsets.symmetric(vertical: 24), child: Center(child: Text('Statistiques indisponibles.', style: type(15, color: Night.muted), textAlign: TextAlign.center)));
    }
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Night.raised.withValues(alpha: 0.5), borderRadius: BorderRadius.circular(20), border: Border.all(color: Night.line.withValues(alpha: 0.18))),
      child: Column(children: [
        for (int i = 0; i < stats.length; i++) ...[
          _StatRow(stat: stats[i]),
          if (i != stats.length - 1) const SizedBox(height: 18),
        ],
      ]),
    );
  }
}

class _StatRow extends StatelessWidget {
  const _StatRow({required this.stat});
  final _Stat stat;

  double _n(String s) {
    final m = RegExp(r'[\d.]+').firstMatch(s.replaceAll(',', '.'));
    return double.tryParse(m?.group(0) ?? '') ?? 0;
  }

  @override
  Widget build(BuildContext context) {
    final h = _n(stat.home);
    final a = _n(stat.away);
    final total = (h + a) <= 0 ? 1.0 : (h + a);
    final hp = (h / total).clamp(0.0, 1.0);
    final homeWins = h > a;
    final awayWins = a > h;
    return Column(children: [
      Row(children: [
        SizedBox(width: 54, child: Text(stat.home, textAlign: TextAlign.right, style: display(24, width: 110, color: homeWins ? Night.fg : Night.muted))),
        Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Text(stat.name.toUpperCase(), textAlign: TextAlign.center, style: type(10.5, color: Night.muted, weight: 700)))),
        SizedBox(width: 54, child: Text(stat.away, style: display(24, width: 110, color: awayWins ? Night.fg : Night.muted))),
      ]),
      const SizedBox(height: 8),
      Row(children: [
        Expanded(child: Container(height: 8, decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(999)), alignment: Alignment.centerRight, child: FractionallySizedBox(widthFactor: hp, child: Container(decoration: BoxDecoration(color: homeWins ? Night.fg : Night.fg.withValues(alpha: 0.35), borderRadius: BorderRadius.circular(999)))))),
        const SizedBox(width: 6),
        Expanded(child: Container(height: 8, decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(999)), alignment: Alignment.centerLeft, child: FractionallySizedBox(widthFactor: 1 - hp, child: Container(decoration: BoxDecoration(color: awayWins ? Night.accent : Night.accent.withValues(alpha: 0.35), borderRadius: BorderRadius.circular(999)))))),
      ]),
    ]);
  }
}
