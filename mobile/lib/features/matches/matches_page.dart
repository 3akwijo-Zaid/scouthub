import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/ball.dart';
import '../../shared/cut_out.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import '../../shared/widgets.dart';
import 'followed_clubs.dart';
import 'offline.dart';
import 'words.dart';

typedef _Data = ({List<MatchInfo> matches, List<FirstTime> firsts, List<FollowedClub> clubs});

DateTime _day(DateTime d) => DateTime(d.year, d.month, d.day);

/// The matches of the day, the ones of the reader first. The ball rolls to the chosen day.
class MatchesPage extends StatefulWidget {
  const MatchesPage({super.key});

  @override
  State<MatchesPage> createState() => _MatchesPageState();
}

class _MatchesPageState extends State<MatchesPage> {
  final _today = _day(DateTime.now());
  late final _days = [for (var i = -10; i <= 14; i++) DateTime(_today.year, _today.month, _today.day + i)];
  DateTime? _chosen;

  Future<_Data> _load() async {
    final api = Services.of(context).api;
    Future<List<dynamic>> extra(Future<List<dynamic>> work) async {
      try {
        return await work;
      } on ApiError {
        return const [];
      }
    }

    String iso(DateTime d) => d.toIso8601String().substring(0, 10);
    final firsts = extra(api.kept<List<dynamic>>('/matches/first-times', query: {'days': 30, 'limit': 12})), clubs = extra(api.kept<List<dynamic>>('/followed-clubs'));
    List<dynamic> matches;
    try {
      matches = await api.kept<List<dynamic>>('/matches', query: {'from': iso(_days.first), 'to': iso(_days.last)});
    } catch (_) {
      matches = await OfflineMatches.matchesList();
    }
    return (
      matches: [for (final m in matches) MatchInfo.fromJson(m as Json)],
      firsts: [for (final t in await firsts) FirstTime.fromJson(t as Json)],
      clubs: [for (final c in await clubs) FollowedClub.fromJson(c as Json)],
    );
  }

  /// Today; on a day without football, the last one that had some.
  DateTime _opening(Map<DateTime, List<MatchInfo>> byDay) {
    if (byDay.containsKey(_today)) return _today;
    final past = _days.where((d) => d.isBefore(_today) && byDay.containsKey(d));
    return past.isNotEmpty ? past.last : _days.firstWhere(byDay.containsKey, orElse: () => _today);
  }

  void _choose(DateTime day) {
    HapticFeedback.selectionClick();
    setState(() => _chosen = day);
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    bottom: false,
    child: Loader<_Data>(
      load: _load,
      builder: (context, data, reload) {
        final byDay = <DateTime, List<MatchInfo>>{};
        for (final m in data.matches) {
          byDay.putIfAbsent(_day(m.day), () => []).add(m);
        }
        final chosen = _chosen ?? _opening(byDay), today = byDay[chosen] ?? const <MatchInfo>[];
        final clubs = data.clubs.map((c) => c.id).toSet();
        bool mine(MatchInfo m) => m.mine || clubs.contains(m.homeId) || clubs.contains(m.awayId);
        final leagues = <String, List<MatchInfo>>{};
        for (final m in today.where((m) => !mine(m))) {
          leagues.putIfAbsent(m.league ?? '', () => []).add(m);
        }
        return RefreshIndicator(
          onRefresh: reload, color: Night.accent, backgroundColor: Night.raised,
          child: GestureDetector(
            // a swipe over the matches goes to the next day that has some
            onHorizontalDragEnd: (e) {
              final v = e.primaryVelocity ?? 0;
              if (v.abs() < 300) return;
              final others = _days.where((d) => byDay.containsKey(d) && (v < 0 ? d.isAfter(chosen) : d.isBefore(chosen)));
              if (others.isNotEmpty) _choose(v < 0 ? others.first : others.last);
            },
            child: ListView(
              padding: const EdgeInsets.only(top: 10, bottom: 28),
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(18, 0, 70, 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      StretchTitle(chosen.isBefore(_today) ? 'Ils ont joué' : 'Ils jouent', size: 38),
                      StretchTitle('${f.nearDay(chosen)}.', size: 38, color: Night.accent, width: 76),
                    ],
                  ),
                ),
                const SizedBox(height: 6),
                DayRail(days: _days, chosen: chosen, matches: {for (final MapEntry(:key, :value) in byDay.entries) key: value.length}, mine: {for (final MapEntry(:key, :value) in byDay.entries) if (value.any(mine)) key}, onChosen: _choose),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (today.isEmpty)
                        Padding(padding: const EdgeInsets.only(top: 26), child: Text('Repos dans les cinq grands championnats. Faites rouler le ballon vers un autre jour.', style: type(16, color: Night.muted, height: 1.45))),
                      if (today.any(mine)) ..._group('Les vôtres', today.where(mine).toList(), first: true),
                      for (final MapEntry(key: league, value: list) in leagues.entries) ..._group(f.league(league), list),
                      if (data.firsts.isNotEmpty) const SectionTitle('Vous les aurez vus débuter', note: '20 ans au plus. Leur première apparition, leur premier match entier ou leur premier but.'),
                    ],
                  ),
                ),
                if (data.firsts.isNotEmpty)
                  SizedBox(
                    height: 252,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.symmetric(horizontal: 18),
                      itemCount: data.firsts.length,
                      separatorBuilder: (_, _) => const SizedBox(width: 10),
                      itemBuilder: (context, i) => _FirstCard(data.firsts[i]),
                    ),
                  ),
                Padding(padding: const EdgeInsets.symmetric(horizontal: 18), child: _teams(context, data.clubs, reload)),
              ],
            ),
          ),
        );
      },
    ),
  );

  List<Widget> _group(String title, List<MatchInfo> list, {bool first = false}) => [
    Padding(padding: const EdgeInsets.only(top: 24, bottom: 4), child: Semantics(header: true, child: Text(title, style: display(20, color: first ? Night.accent : Night.fg)))),
    for (final m in list) MatchRow(match: m, key: ValueKey(m.id)),
  ];

  Widget _teams(BuildContext context, List<FollowedClub> clubs, Future<void> Function() reload) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      SectionTitle('Vos équipes', note: clubs.isEmpty ? 'Suivez une équipe : vous serez prévenu avant ses matchs, et du score après.' : null),
      for (final c in clubs)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Panel(
            padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
            onTap: () => context.push('/clubs/${c.id}?nom=${Uri.encodeQueryComponent(c.name)}').then((_) => reload()),
            child: Row(
              children: [
                Crest(clubId: c.id, name: f.club(c.name), size: 42),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(f.club(c.name), style: type(17, weight: 780)),
                      if (c.next != null) Text('${c.next!.atHome ? 'Reçoit' : 'Chez'} ${f.club(c.next!.opponent)}, ${when(c.next!)}', style: type(13.5, color: Night.muted, height: 1.35)),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right_rounded, color: Night.muted),
              ],
            ),
          ),
        ),
      const SizedBox(height: 4),
      OutlinedButton.icon(onPressed: () => context.push('/clubs').then((_) => reload()), icon: const Icon(Icons.shield_outlined), label: const Text('Choisir une équipe')),
    ],
  );
}

/// The days as a touchline. The ball stands on the chosen one and rolls to the next.
class DayRail extends StatefulWidget {
  const DayRail({super.key, required this.days, required this.chosen, required this.matches, required this.mine, required this.onChosen});

  final List<DateTime> days;
  final DateTime chosen;
  final Map<DateTime, int> matches;
  final Set<DateTime> mine;
  final ValueChanged<DateTime> onChosen;

  @override
  State<DayRail> createState() => _DayRailState();
}

class _DayRailState extends State<DayRail> with SingleTickerProviderStateMixin {
  static const _wide = 66.0;

  late final _roll = AnimationController(vsync: this, duration: const Duration(milliseconds: 700), value: 1);
  final _scroll = ScrollController();
  late double _from = _place, _to = _place;

  double get _place => (max(0, widget.days.indexOf(widget.chosen)) + 0.5) * _wide;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _show(jump: true));
  }

  @override
  void didUpdateWidget(DayRail old) {
    super.didUpdateWidget(old);
    if (old.chosen == widget.chosen) return;
    _from = _x;
    _to = _place;
    if (calm(context)) {
      _roll.value = 1;
    } else {
      _roll.forward(from: 0);
    }
    _show();
  }

  double get _x => _from + (_to - _from) * Curves.easeInOutCubic.transform(_roll.value);

  void _show({bool jump = false}) {
    if (!_scroll.hasClients) return;
    final at = (_to - _scroll.position.viewportDimension / 2).clamp(0.0, _scroll.position.maxScrollExtent);
    if (jump || calm(context)) {
      _scroll.jumpTo(at);
    } else {
      _scroll.animateTo(at, duration: const Duration(milliseconds: 700), curve: Curves.easeInOutCubic);
    }
  }

  @override
  void dispose() {
    _roll.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 134,
    child: SingleChildScrollView(
      controller: _scroll,
      scrollDirection: Axis.horizontal,
      child: SizedBox(
        width: widget.days.length * _wide,
        child: AnimatedBuilder(
          animation: _roll,
          builder: (_, child) => CustomPaint(foregroundPainter: _RailPainter(_x), child: child),
          child: Row(children: [for (final d in widget.days) _button(d)]),
        ),
      ),
    ),
  );

  Widget _button(DateTime day) {
    final on = day == widget.chosen, count = widget.matches[day] ?? 0, colour = on ? Night.fg : count > 0 ? Night.muted : Night.muted.withValues(alpha: 0.5);
    return Semantics(
      button: true, selected: on, excludeSemantics: true,
      label: '${f.nearDay(day)}, ${count == 0 ? 'repos' : f.plural(count, 'match')}',
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => widget.onChosen(day),
        child: SizedBox(
          width: _wide,
          child: Column(
            children: [
              const SizedBox(height: 42),
              Container(width: 8, height: 8, decoration: BoxDecoration(shape: BoxShape.circle, color: widget.mine.contains(day) ? Night.accent : count > 0 ? Night.muted : Night.raised)),
              const SizedBox(height: 7),
              Text(f.shortWeekday(day), style: type(12.5, color: colour)),
              Text('${day.day}', style: display(27, width: on ? 118 : 76, color: colour)),
              const SizedBox(height: 4),
              Text(count == 0 ? 'repos' : f.plural(count, 'match'), maxLines: 1, style: type(11.5, color: colour)),
            ],
          ),
        ),
      ),
    );
  }
}

class _RailPainter extends CustomPainter {
  const _RailPainter(this.x);

  final double x;

  @override
  void paint(Canvas canvas, Size size) {
    const y = 46.0, r = 15.0;
    canvas.drawLine(const Offset(0, y), Offset(size.width, y), Paint()..color = Night.line.withValues(alpha: 0.35)..strokeWidth = 1.5);
    drawBall(canvas, Offset(x, y - r - 1), r, turned(ballAtRest, (0, 0, 1), x / r));
  }

  @override
  bool shouldRepaint(_RailPainter old) => old.x != x;
}

/// Two teams, the score or the time, and who scored.
class MatchRow extends StatelessWidget {
  const MatchRow({super.key, required this.match});

  final MatchInfo match;

  @override
  Widget build(BuildContext context) {
    final m = match, live = m.liveNow ? m.live : null, over = m.played, gap = over ? (m.homeGoals! - m.awayGoals!).sign : 0;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => context.push('/matchs/${m.id}'),
      child: Container(
      padding: const EdgeInsets.symmetric(vertical: 11),
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: Night.line.withValues(alpha: 0.18)))),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(child: _side(context, m.homeId, m.home, home: true, lost: gap < 0)),
              SizedBox(
                width: 78,
                child: live != null
                    ? Column(mainAxisSize: MainAxisSize.min, children: [
                        Text('${live.homeGoals ?? 0}–${live.awayGoals ?? 0}', textAlign: TextAlign.center, style: display(27, color: Night.accent)),
                        if (live.displayClock != null && live.displayClock!.isNotEmpty)
                          Text(live.displayClock!, textAlign: TextAlign.center, style: type(10, weight: 700, color: Night.accent)),
                      ])
                    : Text(
                        over ? '${m.homeGoals}–${m.awayGoals}' : m.kickoff == null ? 'À fixer' : f.hour(m.kickoff!),
                        textAlign: TextAlign.center,
                        style: over ? display(27) : m.kickoff == null ? type(13, color: Night.muted) : display(19, color: Night.accent),
                      ),
              ),
              Expanded(child: _side(context, m.awayId, m.away, lost: gap > 0)),
            ],
          ),
          if (m.events.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 7),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(child: _scorers(context, m.homeId, home: true)),
                  const Padding(padding: EdgeInsets.fromLTRB(12, 3, 12, 0), child: BallIcon(size: 14)),
                  Expanded(child: _scorers(context, m.awayId)),
                ],
              ),
            ),
        ],
      ),
      ),
    );
  }

  Widget _side(BuildContext context, int id, String full, {bool home = false, required bool lost}) {
    final name = f.club(full);
    final parts = [
      Crest(clubId: id, name: name),
      const SizedBox(width: 9),
      Flexible(child: Text(name, maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: home ? TextAlign.right : TextAlign.left, style: type(15, weight: lost ? 540 : 780, color: lost ? Night.muted : Night.fg, height: 1.1))),
    ];
    return Semantics(
      button: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => context.push('/clubs/$id?nom=${Uri.encodeQueryComponent(full)}'),
        child: Row(mainAxisAlignment: home ? MainAxisAlignment.end : MainAxisAlignment.start, children: home ? parts.reversed.toList() : parts),
      ),
    );
  }

  /// The young ones and those the reader follows stand out.
  Widget _scorers(BuildContext context, int clubId, {bool home = false}) => Wrap(
    alignment: home ? WrapAlignment.end : WrapAlignment.start,
    spacing: 9,
    runSpacing: 5,
    children: [
      for (final e in match.events.where((e) => e.clubId == clubId))
        GestureDetector(
          onTap: () => context.push('/joueurs/${e.playerId}'),
          child: Text.rich(
            TextSpan(
              children: [
                if (e.kind != 'GOAL')
                  WidgetSpan(
                    alignment: PlaceholderAlignment.middle,
                    child: Container(width: 8, height: 11, margin: const EdgeInsets.only(right: 4), decoration: BoxDecoration(color: e.kind == 'RED' ? const Color(0xFFEF323C) : const Color(0xFFFACC15), borderRadius: BorderRadius.circular(2))),
                  ),
                TextSpan(text: '${e.name.split(' ').last} ${e.minute}’'),
                if ((e.age ?? 99) <= 20) TextSpan(text: ' ${e.age} ans', style: type(12.5, weight: 700, color: Night.accent)),
              ],
            ),
            style: type(12.5, weight: e.mine || (e.age ?? 99) <= 20 ? 760 : 500, color: e.mine ? Night.accent : (e.age ?? 99) <= 20 ? Night.fg : Night.muted),
          ),
        ),
    ],
  );
}

/// The first time of a young player.
class _FirstCard extends StatelessWidget {
  const _FirstCard(this.first);

  final FirstTime first;

  @override
  Widget build(BuildContext context) {
    final goal = first.kind == 'GOAL', word = switch (first.kind) { 'GOAL' => 'Premier but', 'FULL' => 'Premier match entier', _ => 'Première apparition' };
    return SizedBox(
      width: 172,
      child: Panel(
        color: Night.raised,
        padding: EdgeInsets.zero,
        onTap: () => context.push('/joueurs/${first.playerId}'),
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (first.age != null) Positioned(right: 6, top: 4, child: ExcludeSemantics(child: Text('${first.age}', style: display(74, color: Night.fg.withValues(alpha: 0.12))))),
            Positioned(left: 0, right: 0, top: 6, child: Center(child: CutOut(face: (id: first.playerId, name: first.name), size: 132))),
            Positioned(
              left: 13, right: 13, bottom: 12,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [if (goal) const Padding(padding: EdgeInsets.only(right: 6), child: BallIcon(size: 14)), Expanded(child: Text(word, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(13, weight: 720, color: Night.accent)))]),
                  const SizedBox(height: 3),
                  Text(first.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: display(18)),
                  const SizedBox(height: 5),
                  Text('Contre ${f.club(first.match.opponent)}, ${f.nearDay(first.match.day)}', maxLines: 2, overflow: TextOverflow.ellipsis, style: type(12.5, color: Night.muted, height: 1.3)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
