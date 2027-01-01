import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/ball.dart';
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
      attendance: (j['attendance'] as num?)?.toInt() ?? (v?['attendance'] as num?)?.toInt(),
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
  const _Slot({required this.name, this.id, this.internalId, this.number, this.pos});
  final String name;
  final int? id, internalId;
  final String? number, pos;
  factory _Slot.fromJson(Json j) {
    final p = j['player'] as Json? ?? const {};
    final number = p['number'] ?? p['jersey'];
    return _Slot(name: (p['name'] ?? '') as String, id: (p['id'] as num?)?.toInt(), internalId: (p['internalId'] as num?)?.toInt(), number: number?.toString().trim(), pos: (p['pos'] as String?)?.trim());
  }
}

class _Stat {
  const _Stat({required this.key, required this.name, required this.home, required this.away});
  final String key, name, home, away;
  factory _Stat.fromJson(Json j) => _Stat(key: (j['key'] ?? '') as String, name: (j['name'] ?? '') as String, home: '${j['home'] ?? ''}', away: '${j['away'] ?? ''}');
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


class _Mark {
  const _Mark(this.kind, this.minute);
  final String kind, minute;
}

const _accentMap = <String, String>{
  'à': 'a', 'á': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a', 'å': 'a',
  'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
  'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i',
  'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'õ': 'o', 'ø': 'o',
  'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u',
  'ç': 'c', 'ñ': 'n', 'ý': 'y', 'ÿ': 'y', 'œ': 'oe', 'æ': 'ae', 'ß': 'ss',
};

String _normName(String value) {
  final lower = value.toLowerCase();
  final buffer = StringBuffer();
  for (final ch in lower.split('')) {
    buffer.write(_accentMap[ch] ?? ch);
  }
  return buffer.toString().replaceAll(RegExp(r'[^a-z0-9]+'), ' ').trim();
}

String _lastNameOf(String value) {
  final parts = _normName(value).split(' ').where((p) => p.isNotEmpty).toList();
  return parts.isEmpty ? '' : parts.last;
}

bool _samePlayerName(String? a, String? b) {
  final an = _normName(a ?? ''), bn = _normName(b ?? '');
  if (an.isEmpty || bn.isEmpty) return false;
  if (an == bn || an.contains(bn) || bn.contains(an)) return true;
  final al = _lastNameOf(an), bl = _lastNameOf(bn);
  return al.length > 2 && al == bl;
}

String _minuteLabel(String clock) => clock.replaceAll("'", '’');

int _clockValue(String clock) {
  final match = RegExp(r'\d+').firstMatch(clock);
  return int.tryParse(match?.group(0) ?? '') ?? 999;
}

List<_Slot> _slotsOf(_Lineup lineup) => [...lineup.startXI, ...lineup.substitutes];

String _teamSide(_Lineup lineup, MatchInfo match) {
  if (lineup.side == 'home' || lineup.side == 'away') return lineup.side;
  final name = _normName(f.club(lineup.teamName));
  final home = _normName(f.club(match.home)), away = _normName(f.club(match.away));
  if (name.isNotEmpty && (name == home || home.contains(name) || name.contains(home))) return 'home';
  if (name.isNotEmpty && (name == away || away.contains(name) || name.contains(away))) return 'away';
  return '';
}

String _eventSide(_Event event, MatchInfo match, List<_Lineup> lineups) {
  if (event.side == 'home' || event.side == 'away') return event.side;
  final ids = [event.playerInId, event.playerOutId, event.playerId].whereType<int>().toList();
  if (ids.isNotEmpty) {
    for (final lineup in lineups) {
      if (_slotsOf(lineup).any((slot) => (slot.internalId != null && ids.contains(slot.internalId)) || (slot.id != null && ids.contains(slot.id)))) {
        return _teamSide(lineup, match);
      }
    }
  }
  final names = [event.playerIn, event.playerOut, event.player].whereType<String>().where((name) => name.isNotEmpty).toList();
  if (names.isNotEmpty) {
    for (final lineup in lineups) {
      if (_slotsOf(lineup).any((slot) => names.any((name) => _samePlayerName(slot.name, name)))) {
        return _teamSide(lineup, match);
      }
    }
  }
  final text = _normName(event.text ?? '');
  if (text.isNotEmpty) {
    for (final lineup in lineups) {
      final name = _normName(f.club(lineup.teamName));
      if (name.isNotEmpty && text.contains(name)) return _teamSide(lineup, match);
    }
  }
  return '';
}

String _assistFromText(String? text) {
  if (text == null || text.isEmpty) return '';
  final match = RegExp(r'Assisted by\s+(.+?)(?=\s+(?:with|following|after|from)\b|[.,]|$)', caseSensitive: false).firstMatch(text);
  return match?.group(1)?.trim() ?? '';
}

String _playerKey(_Slot slot) => slot.internalId != null ? 'id:${slot.internalId}' : 'name:${_normName(slot.name)}';

Map<String, List<_Mark>> _lineupMarks(_Lineup team, MatchInfo match, List<_Lineup> teams, List<_Event> events) {
  final marks = <String, List<_Mark>>{};
  final slots = _slotsOf(team);
  final side = _teamSide(team, match);
  _Slot? findSlot({int? id, String? name}) {
    if (id != null) {
      for (final slot in slots) {
        if ((slot.internalId != null && slot.internalId == id) || (slot.id != null && slot.id == id)) return slot;
      }
    }
    if (name != null && name.isNotEmpty) {
      for (final slot in slots) {
        if (_samePlayerName(slot.name, name)) return slot;
      }
    }
    return null;
  }
  void add(_Slot? slot, String kind, String clock) {
    if (slot == null) return;
    (marks[_playerKey(slot)] ??= []).add(_Mark(kind, clock));
  }
  for (final event in events) {
    if (event.substitution) {
      add(findSlot(id: event.playerInId, name: event.playerIn), 'in', event.clock);
      add(findSlot(id: event.playerOutId, name: event.playerOut), 'off', event.clock);
      continue;
    }
    if (_eventSide(event, match, teams) != side) continue;
    if (event.scoringPlay) {
      add(findSlot(id: event.playerId, name: event.player), event.ownGoal ? 'own' : 'goal', event.clock);
      final assist = _assistFromText(event.text);
      if (assist.isNotEmpty) add(findSlot(name: assist), 'assist', event.clock);
    }
    if (event.yellowCard) add(findSlot(id: event.playerId, name: event.player), 'yellow', event.clock);
    if (event.redCard) add(findSlot(id: event.playerId, name: event.player), 'red', event.clock);
  }
  for (final list in marks.values) {
    list.sort((a, b) => _clockValue(a.minute).compareTo(_clockValue(b.minute)));
  }
  return marks;
}

List<_Event> _localEvents(MatchInfo match) => [
  for (final e in match.events)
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

String _when(MatchInfo m) {
  final day = m.day.year > 2000 ? f.nearDay(m.day) : 'Date à confirmer';
  if (m.kickoff == null) return '$day, heure à confirmer';
  return '$day à ${f.hour(m.kickoff!)}';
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
    const tabs = ['Résumé', 'Temps forts', 'Compositions', 'Stats'];
    final league = f.league(m.league ?? '');
    final lead = [
      if (league.isNotEmpty) '$league${m.matchday != null ? ', journée ${m.matchday}' : ''}',
      _when(m),
    ].join(' · ');

    return RefreshIndicator(
      onRefresh: widget.reload,
      color: Night.accent,
      backgroundColor: Night.raised,
      child: ListView(
        padding: EdgeInsets.fromLTRB(16, 6, 16, 28 + MediaQuery.paddingOf(context).bottom),
        children: [
          Align(
            alignment: Alignment.centerLeft,
            child: InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: () => context.canPop() ? context.pop() : context.go('/matchs'),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.arrow_back_rounded, size: 18, color: Night.muted),
                  const SizedBox(width: 4),
                  Text('Matchs', style: type(13.5, weight: 600, color: Night.muted)),
                ]),
              ),
            ),
          ),
          const SizedBox(height: 6),
          Text('${f.club(m.home)} – ${f.club(m.away)}', style: display(30, width: 106).copyWith(height: 1.02)),
          const SizedBox(height: 8),
          Text(lead, style: type(14, color: Night.muted, height: 1.4)),
          const SizedBox(height: 20),
          _Hero(match: m, summary: s, over: over, homeGoals: homeGoals, awayGoals: awayGoals),
          const SizedBox(height: 24),
          _Tabs(tabs: tabs, selected: _tab, onSelect: (i) => setState(() => _tab = i)),
          const SizedBox(height: 20),
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 180),
            child: KeyedSubtree(
              key: ValueKey(_tab),
              child: switch (_tab) {
                0 => _ResumeTab(match: m, summary: s, over: over),
                1 => _EventsTab(match: m, timeline: timeline, lineups: s?.lineups ?? const []),
                2 => _LineupsTab(summary: s, match: m),
                _ => _StatsTab(summary: s),
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _Hero extends StatelessWidget {
  const _Hero({required this.match, required this.summary, required this.over, required this.homeGoals, required this.awayGoals});
  final MatchInfo match;
  final _Summary? summary;
  final bool over;
  final List<MatchEvent> homeGoals, awayGoals;

  @override
  Widget build(BuildContext context) {
    final m = match, s = summary;
    final venue = s?.venueName;
    final city = s?.venueCity;
    final attendance = s?.attendance;
    final status = over ? 'Terminé' : (m.kickoff != null ? 'Coup d’envoi' : 'Horaire à confirmer');
    final meta = <String>[
      if (f.league(m.league ?? '').isNotEmpty) f.league(m.league ?? ''),
      if (m.matchday != null) 'Journée ${m.matchday}',
      if (venue != null && venue.isNotEmpty) '$venue${city != null && city.isNotEmpty ? ', $city' : ''}',
      if (attendance != null && attendance > 0) '${f.thousands(attendance)} spectateurs',
    ];
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: Night.line.withValues(alpha: 0.20)),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Colors.white.withValues(alpha: 0.06), Colors.white.withValues(alpha: 0.01)],
        ),
      ),
      child: Column(children: [
        Row(children: [
          Expanded(child: _HeroTeam(id: m.homeId, name: m.home, home: true)),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Column(children: [
              Text(over ? '${m.homeGoals} – ${m.awayGoals}' : 'vs', style: display(over ? 46 : 36, width: 112).copyWith(height: 0.95)),
              const SizedBox(height: 8),
              Text(status.toUpperCase(), textAlign: TextAlign.center, style: type(10.5, weight: 700, color: Night.muted, spacing: 1.6)),
            ]),
          ),
          Expanded(child: _HeroTeam(id: m.awayId, name: m.away, home: false)),
        ]),
        if (homeGoals.isNotEmpty || awayGoals.isNotEmpty) ...[
          const SizedBox(height: 18),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: _Scorers(goals: homeGoals, alignRight: true)),
            const SizedBox(width: 16),
            Expanded(child: _Scorers(goals: awayGoals, alignRight: false)),
          ]),
        ],
        if (meta.isNotEmpty) ...[
          const SizedBox(height: 16),
          Wrap(alignment: WrapAlignment.center, spacing: 16, runSpacing: 6, children: [
            for (final item in meta) Text(item, style: type(12.5, color: Night.muted)),
          ]),
        ],
      ]),
    );
  }
}

class _HeroTeam extends StatelessWidget {
  const _HeroTeam({required this.id, required this.name, required this.home});
  final int id;
  final String name;
  final bool home;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => context.push('/clubs/$id?nom=${Uri.encodeQueryComponent(name)}'),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: home ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        children: [
          Crest(clubId: id, name: f.club(name), size: 48),
          const SizedBox(height: 8),
          Text(
            f.club(name),
            textAlign: home ? TextAlign.right : TextAlign.left,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: type(15, weight: 860, height: 1.05, spacing: -0.3),
          ),
        ],
      ),
    );
  }
}

class _Scorers extends StatelessWidget {
  const _Scorers({required this.goals, required this.alignRight});
  final List<MatchEvent> goals;
  final bool alignRight;

  @override
  Widget build(BuildContext context) {
    if (goals.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: alignRight ? CrossAxisAlignment.end : CrossAxisAlignment.start,
      children: [
        for (final g in goals)
          GestureDetector(
            onTap: () => context.push('/joueurs/${g.playerId}'),
            child: Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                if (!alignRight) ...[Text('${g.minute}’', style: type(12, color: Night.muted)), const SizedBox(width: 6)],
                Flexible(child: Text(g.name.split(' ').last, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(13.5, weight: 600, color: Night.muted))),
                if (alignRight) ...[const SizedBox(width: 6), Text('${g.minute}’', style: type(12, color: Night.muted))],
              ]),
            ),
          ),
      ],
    );
  }
}

class _Tabs extends StatelessWidget {
  const _Tabs({required this.tabs, required this.selected, required this.onSelect});
  final List<String> tabs;
  final int selected;
  final ValueChanged<int> onSelect;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(4),
    decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.04), borderRadius: BorderRadius.circular(16), border: Border.all(color: Night.line.withValues(alpha: 0.14))),
    child: Row(children: [
      for (var i = 0; i < tabs.length; i++)
        Expanded(child: GestureDetector(
          onTap: () => onSelect(i),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 160),
            padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
            decoration: BoxDecoration(color: selected == i ? Night.bg : Colors.transparent, borderRadius: BorderRadius.circular(12)),
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(tabs[i], maxLines: 1, style: type(12.5, weight: 800, color: selected == i ? Night.fg : Night.muted)),
            ),
          ),
        )),
    ]),
  );
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Text(text, style: type(20, weight: 760, spacing: -0.4)),
  );
}

class _ResumeTab extends StatelessWidget {
  const _ResumeTab({required this.match, required this.summary, required this.over});
  final MatchInfo match;
  final _Summary? summary;
  final bool over;

  @override
  Widget build(BuildContext context) {
    final m = match, s = summary;
    final goals = m.events.where((e) => e.kind == 'GOAL').toList();
    final venue = s?.venueName, city = s?.venueCity, attendance = s?.attendance;
    final infos = <(String, String)>[
      ('Championnat', f.league(m.league ?? '')),
      if (m.matchday != null) ('Journée', '${m.matchday}'),
      ('Date', _when(m)),
      if (venue != null && venue.isNotEmpty) ('Stade', '$venue${city != null && city.isNotEmpty ? ', $city' : ''}'),
      if (attendance != null && attendance > 0) ('Affluence', f.thousands(attendance)),
      ('Statut', over ? 'Terminé' : 'À venir'),
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const _SectionTitle('Le match'),
      Row(children: [
        Expanded(child: _ScorePill(label: f.club(m.home), value: over ? '${m.homeGoals}' : '-')),
        const SizedBox(width: 12),
        Expanded(child: _ScorePill(label: f.club(m.away), value: over ? '${m.awayGoals}' : '-')),
      ]),
      if (goals.isNotEmpty) ...[
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), border: Border.all(color: Night.line.withValues(alpha: 0.15)), color: Colors.white.withValues(alpha: 0.02)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('BUTEURS', style: type(11, weight: 600, color: Night.muted, spacing: 1.7)),
            const SizedBox(height: 12),
            for (var i = 0; i < goals.length; i++) Padding(
              padding: EdgeInsets.only(bottom: i == goals.length - 1 ? 0 : 8),
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => context.push('/joueurs/${goals[i].playerId}'),
                child: Row(children: [
                  Expanded(child: Text(goals[i].name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(14.5, weight: 650))),
                  const SizedBox(width: 12),
                  Text('${goals[i].minute}’', style: type(12.5, color: Night.muted)),
                ]),
              ),
            ),
          ]),
        ),
      ],
      const SizedBox(height: 28),
      const _SectionTitle('Infos match'),
      for (var i = 0; i < infos.length; i++) Padding(
        padding: EdgeInsets.only(bottom: i == infos.length - 1 ? 0 : 12),
        child: Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
          Text(infos[i].$1, style: type(14, color: Night.muted)),
          const SizedBox(width: 16),
          Expanded(child: Text(infos[i].$2, textAlign: TextAlign.right, style: type(14, weight: 600))),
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
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), border: Border.all(color: Night.line.withValues(alpha: 0.15)), color: Colors.white.withValues(alpha: 0.03)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(label.toUpperCase(), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(10.5, weight: 600, color: Night.muted, spacing: 1.5)),
      const SizedBox(height: 8),
      Text(value, style: display(44, width: 112).copyWith(height: 0.95)),
    ]),
  );
}

class _EventsTab extends StatelessWidget {
  const _EventsTab({required this.match, required this.timeline, required this.lineups});
  final MatchInfo match;
  final List<_Event> timeline;
  final List<_Lineup> lineups;

  @override
  Widget build(BuildContext context) {
    final events = timeline.isNotEmpty ? timeline : _localEvents(match);
    if (events.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 28),
        child: Center(child: Text(match.played ? 'Aucun événement majeur disponible.' : 'Les événements apparaîtront ici après le match.', style: type(15, color: Night.muted), textAlign: TextAlign.center)),
      );
    }
    return Column(children: [
      for (var i = 0; i < events.length; i++) Padding(padding: EdgeInsets.only(bottom: i == events.length - 1 ? 0 : 14), child: _TimelineCard(event: events[i], match: match, lineups: lineups)),
    ]);
  }
}

class _TimelineCard extends StatelessWidget {
  const _TimelineCard({required this.event, required this.match, required this.lineups});
  final _Event event;
  final MatchInfo match;
  final List<_Lineup> lineups;

  @override
  Widget build(BuildContext context) {
    final e = event;
    final side = _eventSide(e, match, lineups);
    final teamName = side == 'home' ? f.club(match.home) : side == 'away' ? f.club(match.away) : '';
    final clubId = side == 'home' ? match.homeId : side == 'away' ? match.awayId : null;
    final label = e.redCard
        ? 'Carton rouge'
        : e.yellowCard
            ? 'Carton jaune'
            : e.scoringPlay
                ? (e.ownGoal ? 'But contre son camp' : 'But')
                : e.substitution
                    ? 'Changement'
                    : e.kind;
    final Color border;
    List<Color>? gradient;
    Color? color;
    if (e.redCard) {
      border = const Color(0xFFEF323C).withValues(alpha: 0.40);
      gradient = [const Color(0xFFEF323C).withValues(alpha: 0.16), const Color(0xFFEF323C).withValues(alpha: 0.04)];
    } else if (e.yellowCard) {
      border = const Color(0xFFFACC15).withValues(alpha: 0.40);
      gradient = [const Color(0xFFFACC15).withValues(alpha: 0.16), const Color(0xFFFACC15).withValues(alpha: 0.04)];
    } else if (e.scoringPlay) {
      border = Night.accent.withValues(alpha: 0.30);
      gradient = [Colors.white.withValues(alpha: 0.08), Colors.white.withValues(alpha: 0.02)];
    } else if (e.substitution) {
      border = Night.line.withValues(alpha: 0.20);
      gradient = [Colors.white.withValues(alpha: 0.05), Colors.white.withValues(alpha: 0.01)];
    } else {
      border = Night.line.withValues(alpha: 0.15);
      color = Colors.white.withValues(alpha: 0.02);
    }

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: border),
        color: color,
        gradient: gradient == null ? null : LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: gradient),
      ),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _EventAvatar(event: e),
        const SizedBox(width: 14),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            _EventIcon(event: e),
            const SizedBox(width: 8),
            Expanded(child: Text(label.toUpperCase(), style: type(10.5, weight: 900, color: e.scoringPlay ? Night.accent : Night.muted, spacing: 1.7))),
            if (e.scoringPlay && e.homeScore != null && e.awayScore != null)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(999)),
                child: Text('${e.homeScore} – ${e.awayScore}', style: type(14.5, weight: 900, spacing: -0.2)),
              ),
          ]),
          const SizedBox(height: 6),
          _EventTitle(event: e),
          if (e.text != null && e.text!.trim().isNotEmpty)
            Padding(padding: const EdgeInsets.only(top: 10), child: Text(e.text!.trim(), style: type(14, color: Night.muted, height: 1.5))),
          const SizedBox(height: 10),
          Row(children: [
            if (clubId != null) ...[
              Crest(clubId: clubId, name: teamName, size: 20),
              const SizedBox(width: 7),
            ],
            Expanded(child: Text(teamName, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(11.5, weight: 700, color: Night.muted))),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(color: Night.bg, borderRadius: BorderRadius.circular(999), border: Border.all(color: Night.line.withValues(alpha: 0.20))),
              child: Text(e.clock.isEmpty ? '—' : e.clock, style: type(12, weight: 900, color: Night.muted)),
            ),
          ]),
        ])),
      ]),
    );
  }
}

class _EventAvatar extends StatelessWidget {
  const _EventAvatar({required this.event});
  final _Event event;

  @override
  Widget build(BuildContext context) {
    final e = event;
    if (e.substitution) {
      return SizedBox(width: 80, height: 52, child: Stack(children: [
        Positioned(left: 0, child: _Face(id: e.playerInId, name: e.playerIn ?? '?', size: 52, ring: true)),
        Positioned(left: 28, child: _Face(id: e.playerOutId, name: e.playerOut ?? '?', size: 52, muted: true, ring: true)),
      ]));
    }
    if (e.playerId != null || (e.player ?? '').isNotEmpty) {
      return _Face(id: e.playerId, name: e.player ?? '?', size: 52);
    }
    return Container(
      width: 52,
      height: 52,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.06), borderRadius: BorderRadius.circular(16)),
      child: Text('•', style: type(18, weight: 900, color: Night.muted)),
    );
  }
}

class _EventIcon extends StatelessWidget {
  const _EventIcon({required this.event});
  final _Event event;

  @override
  Widget build(BuildContext context) {
    final e = event;
    Widget? inner;
    if (e.redCard || e.yellowCard) {
      inner = Container(width: 12, height: 16, decoration: BoxDecoration(color: e.redCard ? const Color(0xFFEF323C) : const Color(0xFFFACC15), borderRadius: BorderRadius.circular(2)));
    } else if (e.scoringPlay) {
      inner = const BallIcon(size: 18);
    } else if (e.substitution) {
      inner = const Icon(Icons.swap_horiz_rounded, size: 18, color: Night.fg);
    } else {
      inner = Container(width: 8, height: 8, decoration: BoxDecoration(shape: BoxShape.circle, color: Night.fg.withValues(alpha: 0.4)));
    }
    final bg = e.redCard
        ? const Color(0xFFEF323C).withValues(alpha: 0.20)
        : e.yellowCard
            ? const Color(0xFFFACC15).withValues(alpha: 0.20)
            : e.scoringPlay || e.substitution
                ? Colors.white.withValues(alpha: 0.08)
                : Colors.white.withValues(alpha: 0.06);
    return Container(width: 28, height: 28, alignment: Alignment.center, decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)), child: inner);
  }
}

class _EventTitle extends StatelessWidget {
  const _EventTitle({required this.event});
  final _Event event;

  @override
  Widget build(BuildContext context) {
    final e = event;
    if (e.substitution) {
      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
          Text('IN', style: type(11.5, weight: 900, color: const Color(0xFF34D399))),
          const SizedBox(width: 7),
          Flexible(child: _PlayerLink(id: e.playerInId, name: (e.playerIn ?? '').isEmpty ? 'Entrant' : e.playerIn!, style: type(19, weight: 900, height: 1.15, spacing: -0.4))),
        ]),
        const SizedBox(height: 4),
        Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
          Text('OUT', style: type(11.5, weight: 900, color: const Color(0xFFF87171).withValues(alpha: 0.8))),
          const SizedBox(width: 7),
          Flexible(child: _PlayerLink(id: e.playerOutId, name: (e.playerOut ?? '').isEmpty ? 'Sortant' : e.playerOut!, style: type(16, weight: 600, color: Night.muted))),
        ]),
      ]);
    }
    final name = (e.player ?? '').isEmpty ? e.kind : e.player!;
    return Wrap(crossAxisAlignment: WrapCrossAlignment.end, children: [
      _PlayerLink(id: e.playerId, name: name, style: type(21, weight: 900, height: 1.1, spacing: -0.4)),
      if (e.ownGoal) Padding(padding: const EdgeInsets.only(left: 8, bottom: 1), child: Text('(CSC)', style: type(13, weight: 600, color: Night.muted))),
    ]);
  }
}

class _PlayerLink extends StatelessWidget {
  const _PlayerLink({required this.id, required this.name, required this.style});
  final int? id;
  final String name;
  final TextStyle style;
  @override
  Widget build(BuildContext context) {
    final text = Text(name, style: style);
    if (id == null) return text;
    return GestureDetector(onTap: () => context.push('/joueurs/$id'), child: text);
  }
}

class _Face extends StatelessWidget {
  const _Face({required this.id, required this.name, this.size = 52, this.muted = false, this.radius = 16, this.ring = false});
  final int? id;
  final String name;
  final double size, radius;
  final bool muted, ring;

  @override
  Widget build(BuildContext context) {
    final rounded = BorderRadius.circular(radius);
    Widget fallback() => Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: Colors.white.withValues(alpha: muted ? 0.04 : 0.08), borderRadius: rounded),
      child: Text(name.trim().isEmpty ? '?' : name.trim()[0], style: type(size * 0.30, weight: 900, color: muted ? Night.muted.withValues(alpha: 0.7) : Night.muted)),
    );
    Widget face = id == null
        ? fallback()
        : ClipRRect(
            borderRadius: rounded,
            child: SizedBox(
              width: size,
              height: size,
              child: FutureBuilder(
                future: Services.of(context).pictures.photo(id!),
                builder: (context, photo) => photo.data == null
                    ? fallback()
                    : Image.memory(photo.data!, width: size, height: size, fit: BoxFit.cover, alignment: const Alignment(0, -0.7), gaplessPlayback: true, errorBuilder: (_, _, _) => fallback()),
              ),
            ),
          );
    if (muted) face = Opacity(opacity: 0.55, child: face);
    if (ring) {
      face = Container(
        padding: const EdgeInsets.all(2),
        decoration: BoxDecoration(color: Night.bg, borderRadius: BorderRadius.circular(radius + 2)),
        child: face,
      );
    }
    return face;
  }
}

const Map<String, ({Color bar, Color tint, Color border, Color text, String label})> _roleStyles = {
  'GK': (bar: Color(0xFFFBBF24), tint: Color(0x26FBBF24), border: Color(0x66FBBF24), text: Color(0xFFFDE68A), label: 'Gardien'),
  'DEF': (bar: Color(0xFF38BDF8), tint: Color(0x2638BDF8), border: Color(0x6638BDF8), text: Color(0xFFBAE6FD), label: 'Défenseurs'),
  'MID': (bar: Color(0xFF34D399), tint: Color(0x2634D399), border: Color(0x6634D399), text: Color(0xFFA7F3D0), label: 'Milieux'),
  'ATT': (bar: Color(0xFFFB7185), tint: Color(0x26FB7185), border: Color(0x66FB7185), text: Color(0xFFFDA4AF), label: 'Attaquants'),
};

String _roleKey(String? pos) {
  final p = (pos ?? '').trim().toUpperCase();
  if (p == 'G' || p == 'GK' || p.contains('GOAL')) return 'GK';
  if (p == 'F' || p == 'CF' || p == 'ST' || p == 'W' || p.startsWith('LW') || p.startsWith('RW')) return 'ATT';
  if (p.contains('DM') || p.contains('CM') || p.contains('AM') || p.startsWith('LM') || p.startsWith('RM') || p == 'M' || p.contains('MID')) return 'MID';
  if (p.contains('CD') || p.contains('LB') || p.contains('RB') || p.contains('CB') || p.contains('WB') || p == 'D' || p.contains('DEF')) return 'DEF';
  return 'MID';
}

class _LineupsTab extends StatelessWidget {
  const _LineupsTab({required this.summary, required this.match});
  final _Summary? summary;
  final MatchInfo match;

  @override
  Widget build(BuildContext context) {
    final teams = summary?.lineups ?? const <_Lineup>[];
    if (teams.isEmpty) {
      return Padding(padding: const EdgeInsets.symmetric(vertical: 28), child: Center(child: Text('Compositions indisponibles.', style: type(15, color: Night.muted), textAlign: TextAlign.center)));
    }
    final events = summary?.events.isNotEmpty == true ? summary!.events : _localEvents(match);
    return Column(children: [
      for (var i = 0; i < teams.length; i++) Padding(padding: EdgeInsets.only(bottom: i == teams.length - 1 ? 0 : 22), child: _TeamLineup(team: teams[i], match: match, teams: teams, events: events)),
    ]);
  }
}

class _TeamLineup extends StatelessWidget {
  const _TeamLineup({required this.team, required this.match, required this.teams, required this.events});
  final _Lineup team;
  final MatchInfo match;
  final List<_Lineup> teams;
  final List<_Event> events;

  @override
  Widget build(BuildContext context) {
    final side = _teamSide(team, match);
    final teamId = side == 'home' ? match.homeId : side == 'away' ? match.awayId : team.teamId;
    final accent = side == 'home' ? const Color(0xFF34D399) : const Color(0xFF38BDF8);
    final accent2 = side == 'home' ? const Color(0xFFA3E635) : const Color(0xFF818CF8);
    final markers = _lineupMarks(team, match, teams, events);
    final groups = <String, List<_Slot>>{};
    for (final slot in team.startXI) {
      groups.putIfAbsent(_roleKey(slot.pos), () => []).add(slot);
    }
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        border: Border.all(color: Colors.white.withValues(alpha: 0.10)),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [accent.withValues(alpha: 0.17), Colors.white.withValues(alpha: 0.035), Colors.white.withValues(alpha: 0.015)],
        ),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(28),
        child: Stack(children: [
          Positioned(
            right: -42,
            top: -42,
            child: IgnorePointer(
              child: Container(
                width: 150,
                height: 150,
                decoration: BoxDecoration(shape: BoxShape.circle, color: accent.withValues(alpha: 0.14), boxShadow: [BoxShadow(color: accent.withValues(alpha: 0.18), blurRadius: 50, spreadRadius: 18)]),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                if (teamId != null) Container(
                  width: 56,
                  height: 56,
                  padding: const EdgeInsets.all(6),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.28), blurRadius: 18, offset: const Offset(0, 7))],
                  ),
                  child: Crest(clubId: teamId, name: f.club(team.teamName), size: 44),
                ),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Container(width: 6, height: 6, decoration: BoxDecoration(color: accent2, shape: BoxShape.circle)),
                    const SizedBox(width: 6),
                    Text('COMPOSITION', style: type(10.5, weight: 900, color: accent, spacing: 1.7)),
                  ]),
                  const SizedBox(height: 3),
                  Text(f.club(team.teamName), maxLines: 1, overflow: TextOverflow.ellipsis, style: display(25, width: 110).copyWith(height: 1.0)),
                ])),
                if (team.formation != null && team.formation!.isNotEmpty) Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(color: accent.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(999), border: Border.all(color: accent.withValues(alpha: 0.45))),
                  child: Text(team.formation!, style: type(11.5, weight: 900, color: accent, spacing: 0.4)),
                ),
              ]),
              const SizedBox(height: 16),
              for (final role in const ['GK', 'DEF', 'MID', 'ATT'])
                if (groups[role] != null) ...[
                  Padding(
                    padding: const EdgeInsets.only(top: 8, bottom: 8),
                    child: Row(children: [
                      Container(width: 6, height: 6, decoration: BoxDecoration(color: _roleStyles[role]!.bar, shape: BoxShape.circle)),
                      const SizedBox(width: 7),
                      Text(_roleStyles[role]!.label.toUpperCase(), style: type(10, weight: 900, color: Night.muted, spacing: 1.5)),
                      const SizedBox(width: 7),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.07), borderRadius: BorderRadius.circular(999)),
                        child: Text('${groups[role]!.length}', style: type(9, weight: 900, color: Night.muted)),
                      ),
                    ]),
                  ),
                  for (final slot in groups[role]!) _LineupPlayer(slot: slot, marks: markers[_playerKey(slot)] ?? const []),
                ],
              if (team.substitutes.isNotEmpty) ...[
                const SizedBox(height: 14),
                Row(children: [
                  Container(
                    width: 20,
                    height: 20,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: 0.06), border: Border.all(color: Colors.white.withValues(alpha: 0.10))),
                    child: const Icon(Icons.add_rounded, size: 13, color: Night.muted),
                  ),
                  const SizedBox(width: 7),
                  Text('BANC', style: type(10, weight: 900, color: Night.muted, spacing: 1.5)),
                  const SizedBox(width: 7),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                    decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.07), borderRadius: BorderRadius.circular(999)),
                    child: Text('${team.substitutes.length}', style: type(9, weight: 900, color: Night.muted)),
                  ),
                ]),
                const SizedBox(height: 10),
                for (final slot in team.substitutes) _LineupPlayer(slot: slot, marks: markers[_playerKey(slot)] ?? const [], muted: true),
              ],
            ]),
          ),
        ]),
      ),
    );
  }
}

const Map<String, String> _positionLabels = {
  'gk': 'Gardien', 'g': 'Gardien', 'goalkeeper': 'Gardien',
  'rb': 'Latéral droit', 'lb': 'Latéral gauche',
  'cb': 'Défenseur central', 'rcb': 'Défenseur central', 'lcb': 'Défenseur central',
  'cd-l': 'Défenseur central gauche', 'cd-r': 'Défenseur central droit', 'cd': 'Défenseur central',
  'rwb': 'Piston droit', 'lwb': 'Piston gauche', 'wb': 'Piston',
  'cdm': 'Milieu défensif', 'dm': 'Milieu défensif', 'defensive midfield': 'Milieu défensif',
  'cm': 'Milieu central', 'central midfield': 'Milieu central', 'cm-l': 'Milieu gauche', 'cm-r': 'Milieu droit',
  'cam': 'Milieu offensif', 'am': 'Milieu offensif', 'attacking midfield': 'Milieu offensif',
  'am-l': 'Milieu offensif gauche', 'am-r': 'Milieu offensif droit',
  'rm': 'Milieu droit', 'lm': 'Milieu gauche',
  'rw': 'Ailier droit', 'lw': 'Ailier gauche',
  'st': 'Avant-centre', 'cf': 'Avant-centre', 'centre-forward': 'Avant-centre', 'striker': 'Avant-centre',
  'fw': 'Attaquant', 'f': 'Attaquant', 'forward': 'Attaquant',
  'df': 'Défenseur', 'd': 'Défenseur', 'defender': 'Défenseur',
  'mf': 'Milieu', 'm': 'Milieu', 'midfield': 'Milieu', 'midfielder': 'Milieu',
  'sub': 'Remplaçant',
};

String _positionLabel(String? pos) {
  final raw = (pos ?? '').trim();
  if (raw.isEmpty) return '';
  final key = raw.toLowerCase().replaceAll('.', '');
  return _positionLabels[key] ?? f.role(raw);
}

Widget _markPill({required Color color, required String label, required List<Widget> children}) => Semantics(
  label: label,
  child: Container(
    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
    decoration: BoxDecoration(color: color.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(999), border: Border.all(color: color.withValues(alpha: 0.42))),
    child: Row(mainAxisSize: MainAxisSize.min, children: children),
  ),
);

class _MarkChip extends StatelessWidget {
  const _MarkChip({required this.mark});
  final _Mark mark;

  @override
  Widget build(BuildContext context) {
    final minute = _minuteLabel(mark.minute);
    final text = Text(minute, style: type(10, weight: 900, color: Night.fg, height: 1));
    Widget withGap(Widget icon, String label, Color color) => _markPill(
      color: color,
      label: label,
      children: [icon, const SizedBox(width: 3), text],
    );
    if (mark.kind == 'goal') return withGap(const BallIcon(size: 13), 'But $minute', const Color(0xFF34D399));
    if (mark.kind == 'own') return withGap(const BallIcon(size: 13), 'But contre son camp $minute', const Color(0xFFFB7185));
    if (mark.kind == 'assist') return withGap(const ShoeIcon(size: 12, color: Color(0xFFBAE6FD)), 'Passe décisive $minute', const Color(0xFF38BDF8));
    if (mark.kind == 'yellow') {
      return withGap(
        Container(width: 8, height: 12, decoration: BoxDecoration(color: const Color(0xFFFACC15), borderRadius: BorderRadius.circular(2), boxShadow: [BoxShadow(color: const Color(0xFFFACC15).withValues(alpha: 0.55), blurRadius: 7)])),
        'Carton jaune $minute',
        const Color(0xFFFACC15),
      );
    }
    if (mark.kind == 'red') {
      return withGap(
        Container(width: 8, height: 12, decoration: BoxDecoration(color: const Color(0xFFF43F5E), borderRadius: BorderRadius.circular(2), boxShadow: [BoxShadow(color: const Color(0xFFF43F5E).withValues(alpha: 0.55), blurRadius: 7)])),
        'Carton rouge $minute',
        const Color(0xFFF43F5E),
      );
    }
    if (mark.kind == 'in') {
      return withGap(const Icon(Icons.arrow_upward_rounded, size: 12, color: Color(0xFF34D399)), 'Entré à $minute', const Color(0xFF34D399));
    }
    return withGap(const Icon(Icons.arrow_downward_rounded, size: 12, color: Color(0xFFFB7185)), 'Sorti à $minute', const Color(0xFFFB7185));
  }
}

class _LineupPlayer extends StatelessWidget {
  const _LineupPlayer({required this.slot, required this.marks, this.muted = false});
  final _Slot slot;
  final List<_Mark> marks;
  final bool muted;

  @override
  Widget build(BuildContext context) {
    final role = _roleKey(slot.pos);
    final style = _roleStyles[role]!;
    final pos = _positionLabel(slot.pos);
    final inner = Container(
      margin: const EdgeInsets.only(bottom: 8),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Colors.white.withValues(alpha: muted ? 0.07 : 0.11)),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Colors.white.withValues(alpha: muted ? 0.045 : 0.10), Colors.white.withValues(alpha: 0.02)],
        ),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(18),
        child: Stack(children: [
          Positioned(
            left: 0,
            top: 0,
            bottom: 0,
            child: Container(width: 4, color: style.bar.withValues(alpha: muted ? 0.5 : 1)),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
            child: Row(children: [
              Stack(clipBehavior: Clip.none, children: [
                _Face(id: slot.internalId, name: slot.name, size: 58, radius: 16, muted: muted, ring: true),
                if (slot.number != null && slot.number!.isNotEmpty)
                  Positioned(
                    right: -4,
                    bottom: -4,
                    child: Container(
                      constraints: const BoxConstraints(minWidth: 22),
                      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                      decoration: BoxDecoration(color: Night.bg, borderRadius: BorderRadius.circular(7), border: Border.all(color: Colors.white.withValues(alpha: 0.22))),
                      child: Text(slot.number!, textAlign: TextAlign.center, style: type(10, weight: 900)),
                    ),
                  ),
              ]),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text(slot.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(16.5, weight: 900, height: 1.08, spacing: -0.2, color: muted ? Night.muted : Night.fg))),
                  if (slot.internalId != null) Icon(Icons.chevron_right_rounded, size: 18, color: Night.muted.withValues(alpha: muted ? 0.5 : 0.85)),
                ]),
                if (pos.isNotEmpty || marks.isNotEmpty) ...[
                  const SizedBox(height: 5),
                  Wrap(spacing: 6, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                    if (pos.isNotEmpty)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                        decoration: BoxDecoration(color: style.tint, borderRadius: BorderRadius.circular(999), border: Border.all(color: style.border)),
                        child: Text(pos.toUpperCase(), style: type(8.5, weight: 900, color: style.text, spacing: 0.7)),
                      ),
                    for (final mark in marks) _MarkChip(mark: mark),
                  ]),
                ],
              ])),
            ]),
          ),
        ]),
      ),
    );
    if (slot.internalId == null) return inner;
    return GestureDetector(behavior: HitTestBehavior.opaque, onTap: () => context.push('/joueurs/${slot.internalId}'), child: inner);
  }
}

class _StatsTab extends StatelessWidget {
  const _StatsTab({required this.summary});
  final _Summary? summary;

  @override
  Widget build(BuildContext context) {
    final stats = summary?.stats ?? const <_Stat>[];
    if (stats.isEmpty) {
      return Padding(padding: const EdgeInsets.symmetric(vertical: 28), child: Center(child: Text('Statistiques indisponibles.', style: type(15, color: Night.muted), textAlign: TextAlign.center)));
    }
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(24), border: Border.all(color: Night.line.withValues(alpha: 0.15)), color: Colors.white.withValues(alpha: 0.02)),
      child: Column(children: [
        for (var i = 0; i < stats.length; i++) ...[
          _StatRow(stat: stats[i]),
          if (i != stats.length - 1) const SizedBox(height: 22),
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
    final h = _parse(stat.home), a = _parse(stat.away);
    final total = h + a;
    final hp = total == 0 ? 50.0 : (h / total * 100).clamp(0.0, 100.0);
    final homeWins = h > a, awayWins = a > h;
    final value = type(23, weight: 900, spacing: -0.7);
    return Row(children: [
      SizedBox(width: 58, child: Text(stat.home, textAlign: TextAlign.right, style: value.copyWith(color: homeWins ? Night.fg : Night.muted))),
      const SizedBox(width: 14),
      Expanded(child: Column(children: [
        Text(_statLabel(stat).toUpperCase(), textAlign: TextAlign.center, style: type(11, weight: 600, color: Night.muted, spacing: 1.6)),
        const SizedBox(height: 8),
        ClipRRect(
          borderRadius: BorderRadius.circular(999),
          child: SizedBox(
            height: 10,
            child: Row(children: [
              if (hp > 0) Expanded(flex: math.max(1, (hp * 100).round()), child: Container(color: homeWins ? Night.fg : Night.fg.withValues(alpha: 0.35))),
              if (hp < 100) Expanded(flex: math.max(1, ((100 - hp) * 100).round()), child: Container(color: awayWins ? Night.accent : Night.accent.withValues(alpha: 0.35))),
            ]),
          ),
        ),
      ])),
      const SizedBox(width: 14),
      SizedBox(width: 58, child: Text(stat.away, style: value.copyWith(color: awayWins ? Night.fg : Night.muted))),
    ]);
  }
}

const _statLabels = <String, String>{
  'appearances': 'Apparitions',
  'foulscommitted': 'Fautes commises',
  'fouls': 'Fautes',
  'woncorners': 'Corners obtenus',
  'corners': 'Corners',
  'goalassists': 'Passes décisives',
  'assists': 'Passes décisives',
  'possessionpct': 'Possession',
  'possession': 'Possession',
  'shotassists': 'Passes clés',
  'shotsontarget': 'Tirs cadrés',
  'totalshots': 'Tirs',
  'shots': 'Tirs',
  'shotsblocked': 'Tirs contrés',
  'totalgoals': 'Buts',
  'goals': 'Buts',
  'saves': 'Arrêts',
  'yellowcards': 'Cartons jaunes',
  'redcards': 'Cartons rouges',
  'offsides': 'Hors-jeu',
  'wontackles': 'Tacles réussis',
  'tackles': 'Tacles',
  'interceptions': 'Interceptions',
  'accuratepasses': 'Passes réussies',
  'totalpasses': 'Passes',
  'passes': 'Passes',
  'passpct': 'Précision des passes',
  'passaccuracy': 'Précision des passes',
  'crosses': 'Centres',
  'duelswon': 'Duels gagnés',
  'duels': 'Duels',
  'aerialduelswon': 'Duels aériens gagnés',
  'bigchancescreated': 'Grosses occasions créées',
  'bigchancesmissed': 'Grosses occasions manquées',
  'blocks': 'Contres défensifs',
  'clearances': 'Dégagements',
  'recoveries': 'Ballons récupérés',
  'dribbleswon': 'Dribbles réussis',
};

String _normKey(String value) => value.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '');

String _statLabel(_Stat stat) {
  final key = _normKey(stat.key), name = _normKey(stat.name);
  final mapped = _statLabels[key] ?? _statLabels[name];
  if (mapped != null) return mapped;
  final source = stat.name.trim().isNotEmpty && stat.name.trim() != stat.key.trim() ? stat.name.trim() : stat.key.trim();
  if (source.isEmpty) return 'Statistique';
  final spaced = source.replaceAllMapped(RegExp(r'([a-z0-9])([A-Z])'), (m) => '${m[1]} ${m[2]}').replaceAll(RegExp(r'[_-]+'), ' ').trim();
  if (spaced.isEmpty) return source;
  return spaced[0].toUpperCase() + spaced.substring(1);
}
