import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import '../../shared/widgets.dart';
import 'share_card.dart';

/// A player and his Statistical Twin on one poster. The line between them follows the thumb: whoever gains ground
/// takes over the names and the figures below.
class TwinPage extends StatefulWidget {
  const TwinPage({super.key, required this.id, this.initialTwinId});

  final int id;
  final int? initialTwinId;

  @override
  State<TwinPage> createState() => _TwinPageState();
}

class _TwinPageState extends State<TwinPage> {
  Future<_State>? _future;
  bool _ready = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_ready) return;
    _ready = true;
    _future = _load();
  }

  Future<_State> _load({_Filters filters = const _Filters()}) async {
    final api = Services.of(context).api;
    final target = Player.fromJson(await api.kept<Json>('/players/${widget.id}'));
    final query = <String, Object?>{
      'limit': 10,
      'excludeOwnClub': filters.excludeOwnClub,
      if (filters.position != null) 'position': filters.position,
      if (filters.maxAge != null) 'maxAge': filters.maxAge,
      if (filters.maxValue != null) 'maxValue': filters.maxValue,
    };
    final result = TwinResult.fromJson(await api.kept<Json>('/twins/players/${widget.id}', query: query));
    var selected = 0;
    if (widget.initialTwinId != null) {
      final i = result.twins.indexWhere((t) => t.player.id == widget.initialTwinId);
      if (i >= 0) selected = i;
    }
    return _State(target: target, result: result, filters: filters, selected: selected);
  }

  void _reload(_Filters filters) => setState(() => _future = _load(filters: filters));

  @override
  Widget build(BuildContext context) => Scaffold(
    body: FutureBuilder<_State>(
      future: _future,
      builder: (context, snap) {
        if (snap.hasError) {
          return Empty(title: 'Rien n’est arrivé', text: '${snap.error}', action: OutlinedButton(onPressed: () => _reload(const _Filters()), child: const Text('Réessayer')));
        }
        final state = snap.data;
        if (state == null) return const Center(child: CircularProgressIndicator());
        final result = state.result;
        final match = result.twins.isEmpty ? null : result.twins[state.selected.clamp(0, result.twins.length - 1)];
        return ListView(
          padding: EdgeInsets.only(bottom: 30 + MediaQuery.paddingOf(context).bottom),
          children: [
            SafeArea(bottom: false, child: Padding(
              padding: const EdgeInsets.fromLTRB(8, 4, 18, 0),
              child: Row(children: [
                IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/joueurs/${widget.id}'), icon: const Icon(Icons.arrow_back_rounded)),
                const Expanded(child: StretchTitle('Statistical Twin', size: 28, maxLines: 1)),
              ]),
            )),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 0, 18, 0),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('Même métier, mêmes forces. Comparez le profil à ses sosies statistiques.', style: type(15, color: Night.muted, height: 1.45)),
                const SizedBox(height: 14),
                _filters(state),
              ]),
            ),
            if (match == null)
              Padding(
                padding: const EdgeInsets.all(18),
                child: Empty(
                  title: 'Aucun profil proche',
                  text: 'Personne ne passe ces filtres ou ne ressemble assez à ce joueur.',
                  action: FilledButton(onPressed: () => _reload(const _Filters()), child: const Text('Effacer les filtres')),
                ),
              )
            else ...[
              _DuelBlock(
                key: ValueKey('${result.target.id}-${match.player.id}-${state.selected}'),
                result: result,
                match: match,
                onShare: () => showShareCard(context, TwinResult(target: result.target, profile: result.profile, strengths: result.strengths, peers: result.peers, twins: [match])),
                onOpenTwin: () => context.push('/joueurs/${match.player.id}'),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 8, 18, 0),
                child: SectionTitle(
                  'Les ${result.twins.length} profils les plus proches',
                  note: 'Sur ${result.candidates > 0 ? result.candidates : result.poolSize} joueurs${result.peers.isEmpty ? '' : ' ${result.peers}'}${result.candidates > 0 ? ', avec assez de minutes.' : '.'}',
                ),
              ),
              for (var i = 0; i < result.twins.length; i++)
                _TwinRow(
                  twin: result.twins[i],
                  selected: i == state.selected,
                  onTap: () => setState(() => _future = Future.value(_State(target: state.target, result: result, filters: state.filters, selected: i))),
                ),
            ],
          ],
        );
      },
    ),
  );
}

class _State {
  const _State({required this.target, required this.result, required this.filters, required this.selected});
  final Player target;
  final TwinResult result;
  final _Filters filters;
  final int selected;
}

class _Filters {
  const _Filters({this.position, this.maxAge, this.maxValue, this.excludeOwnClub = false});
  final String? position;
  final int? maxAge;
  final int? maxValue;
  final bool excludeOwnClub;

  _Filters copy({String? position, int? maxAge, int? maxValue, bool? excludeOwnClub, bool clearPosition = false, bool clearAge = false, bool clearValue = false}) => _Filters(
    position: clearPosition ? null : (position ?? this.position),
    maxAge: clearAge ? null : (maxAge ?? this.maxAge),
    maxValue: clearValue ? null : (maxValue ?? this.maxValue),
    excludeOwnClub: excludeOwnClub ?? this.excludeOwnClub,
  );
}

extension on _TwinPageState {
  Widget _filters(_State state) {
    final fl = state.filters;
    Widget chip(String label, bool on, VoidCallback tap) => PickChip(label: label, selected: on, onTap: tap);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final e in const <(String, String?)>[('Son poste', null), ('Tous postes', 'any'), ('Attaquants', 'Attack'), ('Milieux', 'Midfield'), ('Défenseurs', 'Defender')])
          chip(e.$1, fl.position == e.$2, () => _reload(fl.copy(position: e.$2, clearPosition: e.$2 == null))),
        chip('Hors club', fl.excludeOwnClub, () => _reload(fl.copy(excludeOwnClub: !fl.excludeOwnClub))),
        chip('U23 · ≤20M€', fl.maxAge == 23 && fl.maxValue == 20000000, () => _reload(fl.copy(maxAge: 23, maxValue: 20000000))),
        chip('U25 · ≤40M€', fl.maxAge == 25 && fl.maxValue == 40000000, () => _reload(fl.copy(maxAge: 25, maxValue: 40000000))),
        chip('Sans limite', fl.maxAge == null && fl.maxValue == null && fl.position == null && !fl.excludeOwnClub, () => _reload(const _Filters())),
      ]),
    ]);
  }
}

class _TwinRow extends StatelessWidget {
  const _TwinRow({required this.twin, required this.selected, required this.onTap});
  final Twin twin;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = twin.player;
    return Padding(
      padding: const EdgeInsets.fromLTRB(18, 0, 18, 10),
      child: Panel(
        color: selected ? Night.raised : Night.mist,
        padding: const EdgeInsets.all(12),
        onTap: onTap,
        child: Row(children: [
          Avatar(face: (id: p.id, name: p.name), size: 46),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(15, weight: 760)),
            const SizedBox(height: 3),
            Text([?p.club, ?p.position, if (p.age != null) '${p.age} ans'].join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(12.5, color: Night.muted)),
          ])),
          const SizedBox(width: 10),
          Text('${f.decimal(twin.score, 0)}%', style: display(20, color: selected ? Night.accent : Night.fg, width: 90)),
        ]),
      ),
    );
  }
}

class _DuelBlock extends StatefulWidget {
  const _DuelBlock({super.key, required this.result, required this.match, required this.onShare, required this.onOpenTwin});
  final TwinResult result;
  final Twin match;
  final VoidCallback onShare;
  final VoidCallback onOpenTwin;

  @override
  State<_DuelBlock> createState() => _DuelBlockState();
}

class _DuelBlockState extends State<_DuelBlock> with SingleTickerProviderStateMixin {
  static const _edge = 0.06;
  late final _line = AnimationController(vsync: this, value: 1 - _edge, lowerBound: _edge, upperBound: 1 - _edge, duration: const Duration(milliseconds: 1100));

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (calm(context)) { _line.value = 0.5; } else { _line.animateTo(0.5, curve: Curves.easeInOutCubicEmphasized); }
    });
  }

  @override
  void dispose() { _line.dispose(); super.dispose(); }

  void _move(double by) {
    final before = _line.value;
    _line.value = before + by;
    if ((before < 0.5) != (_line.value < 0.5)) HapticFeedback.selectionClick();
  }

  @override
  Widget build(BuildContext context) {
    final result = widget.result;
    final match = widget.match;
    final his = result.target;
    final twin = match.player;
    return Column(children: [
      SizedBox(
        height: (MediaQuery.sizeOf(context).height * 0.48).clamp(300, 480),
        child: LayoutBuilder(builder: (context, box) => AnimatedBuilder(
          animation: _line,
          child: Poster(face: (id: his.id, name: his.name), gap: 7),
          builder: (context, front) {
            final at = _line.value, x = box.maxWidth * at;
            return GestureDetector(
              behavior: HitTestBehavior.opaque,
              onHorizontalDragUpdate: (e) => _move(e.delta.dx / box.maxWidth),
              child: Stack(fit: StackFit.expand, children: [
                Poster(key: const ValueKey('twin'), face: (id: twin.id, name: twin.name), paper: Night.accent, gap: 7),
                ClipRect(key: const ValueKey('him'), clipper: _Before(at), child: front),
                Positioned(left: x - 2, top: 0, bottom: 0, width: 4, child: const ColoredBox(color: Night.fg)),
                const IgnorePointer(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000B1120), Night.bg], stops: [0.5, 0.88])))),
                Positioned(left: x - 26, top: box.maxHeight * 0.46, width: 52, height: 52, child: const DecoratedBox(decoration: BoxDecoration(color: Night.fg, shape: BoxShape.circle), child: Icon(Icons.compare_arrows_rounded, color: Night.bg, size: 28))),
                Positioned(left: 18, right: 18, bottom: 4, child: IgnorePointer(child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                  Expanded(child: _name(his, at, TextAlign.left)),
                  const SizedBox(width: 14),
                  Expanded(child: _name(twin, 1 - at, TextAlign.right)),
                ]))),
              ]),
            );
          },
        )),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(18, 16, 18, 0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Text('${f.decimal(match.score, 0)} %', style: display(52, color: Night.accent, width: 100)),
            const SizedBox(width: 14),
            Expanded(child: Text('de profil commun avec ${match.player.name}.', style: type(15, color: Night.muted, height: 1.4))),
          ]),
          const SizedBox(height: 14),
          Row(children: [
            Expanded(child: FilledButton.icon(onPressed: widget.onShare, icon: const Icon(Icons.ios_share_rounded), label: const Text('Partager'))),
            const SizedBox(width: 12),
            Expanded(child: OutlinedButton(onPressed: widget.onOpenTwin, child: const Text('Voir le profil'))),
          ]),
          const SectionTitle('Chiffre contre chiffre', note: 'Par 90 minutes. Déplacez la ligne entre les deux visages.'),
          for (final (i, g) in match.gaps.indexed)
            Rise(order: i.clamp(0, 6), child: _Row(line: _line, label: g.label, mine: g.mine, his: g.his, strong: result.strengths.contains(g.key), names: (result.target.name, match.player.name))),
        ]),
      ),
    ]);
  }

  Widget _name(Player p, double share, TextAlign align) => Column(
    crossAxisAlignment: align == TextAlign.left ? CrossAxisAlignment.start : CrossAxisAlignment.end,
    mainAxisSize: MainAxisSize.min,
    children: [
      Text(p.name, textAlign: align, maxLines: 3, overflow: TextOverflow.ellipsis, style: display(25, width: lerpDouble(64, 112, share)!)),
      const SizedBox(height: 6),
      Text([?p.club, if (p.marketValue != null) f.money(p.marketValue)].join(', '), textAlign: align, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(13.5, color: Night.muted, height: 1.3)),
    ],
  );
}

class _Before extends CustomClipper<Rect> {
  const _Before(this.at);
  final double at;
  @override
  Rect getClip(Size size) => Rect.fromLTWH(0, 0, size.width * at, size.height);
  @override
  bool shouldReclip(_Before old) => old.at != at;
}

class _Row extends StatelessWidget {
  const _Row({required this.line, required this.label, required this.mine, required this.his, required this.strong, required this.names});
  final Animation<double> line;
  final String label;
  final double mine, his;
  final bool strong;
  final (String, String) names;

  @override
  Widget build(BuildContext context) {
    final share = mine + his == 0 ? 0.5 : (mine / (mine + his)).clamp(0.04, 0.96);
    return Semantics(
      label: '$label : ${names.$1} ${f.decimal(mine, 2)}, ${names.$2} ${f.decimal(his, 2)}',
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Column(children: [
          AnimatedBuilder(animation: line, builder: (context, _) => Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
            SizedBox(width: 78, child: _figure(mine, line.value, TextAlign.left)),
            Expanded(child: Text(label, textAlign: TextAlign.center, style: type(14, weight: strong ? 760 : 500, color: strong ? Night.fg : Night.muted, height: 1.2))),
            SizedBox(width: 78, child: _figure(his, 1 - line.value, TextAlign.right)),
          ])),
          const SizedBox(height: 7),
          ClipRRect(borderRadius: BorderRadius.circular(4), child: TweenAnimationBuilder<double>(
            tween: Tween(begin: 0.5, end: share),
            duration: calm(context) ? Duration.zero : const Duration(milliseconds: 900),
            curve: Curves.easeOutBack,
            builder: (context, t, _) {
              final left = (t.clamp(0.02, 0.98) * 1000).round();
              return SizedBox(height: 8, child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Expanded(flex: left, child: const ColoredBox(color: Color(0xFF7C9BE6))),
                const SizedBox(width: 3),
                Expanded(flex: 1000 - left, child: const ColoredBox(color: Night.accent)),
              ]));
            },
          )),
        ]),
      ),
    );
  }

  Widget _figure(double value, double share, TextAlign align) => SizedBox(height: 30, child: FittedBox(
    fit: BoxFit.scaleDown,
    alignment: align == TextAlign.left ? Alignment.centerLeft : Alignment.centerRight,
    child: Text(f.decimal(value, 2), style: type(lerpDouble(16, 27, share)!, weight: lerpDouble(520, 860, share)!, width: lerpDouble(80, 114, share)!)),
  ));
}

/// Generic duel used by season duel page.
class Duel extends StatefulWidget {
  const Duel({super.key, required this.left, required this.right, required this.gaps, required this.header, required this.actions, this.strengths = const []});

  final Player left, right;
  final List<Gap> gaps;
  final List<String> strengths;
  final Widget header;
  final List<Widget> actions;

  @override
  State<Duel> createState() => _DuelState();
}

class _DuelState extends State<Duel> with SingleTickerProviderStateMixin {
  static const _edge = 0.06;
  late final _line = AnimationController(vsync: this, value: 1 - _edge, lowerBound: _edge, upperBound: 1 - _edge, duration: const Duration(milliseconds: 1100));

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (calm(context)) { _line.value = 0.5; } else { _line.animateTo(0.5, curve: Curves.easeInOutCubicEmphasized); }
    });
  }

  @override
  void dispose() { _line.dispose(); super.dispose(); }

  void _move(double by) {
    final before = _line.value;
    _line.value = before + by;
    if ((before < 0.5) != (_line.value < 0.5)) HapticFeedback.selectionClick();
  }

  @override
  Widget build(BuildContext context) {
    final his = widget.left, twin = widget.right;
    return Stack(children: [
      ListView(padding: EdgeInsets.only(bottom: 110 + MediaQuery.paddingOf(context).bottom), children: [
        SizedBox(height: (MediaQuery.sizeOf(context).height * 0.54).clamp(320, 560), child: LayoutBuilder(builder: (context, box) => AnimatedBuilder(
          animation: _line,
          child: Poster(face: (id: his.id, name: his.name), gap: 7),
          builder: (context, front) {
            final at = _line.value, x = box.maxWidth * at;
            return GestureDetector(behavior: HitTestBehavior.opaque, onHorizontalDragUpdate: (e) => _move(e.delta.dx / box.maxWidth), child: Stack(fit: StackFit.expand, children: [
              Poster(key: const ValueKey('twin'), face: (id: twin.id, name: twin.name), paper: Night.accent, gap: 7),
              ClipRect(key: const ValueKey('him'), clipper: _Before(at), child: front),
              Positioned(left: x - 2, top: 0, bottom: 0, width: 4, child: const ColoredBox(color: Night.fg)),
              const IgnorePointer(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000B1120), Night.bg], stops: [0.5, 0.88])))),
              Positioned(left: x - 26, top: box.maxHeight * 0.46, width: 52, height: 52, child: const DecoratedBox(decoration: BoxDecoration(color: Night.fg, shape: BoxShape.circle), child: Icon(Icons.compare_arrows_rounded, color: Night.bg, size: 28))),
              Positioned(left: 18, right: 18, bottom: 4, child: IgnorePointer(child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Expanded(child: _name(his, at, TextAlign.left)),
                const SizedBox(width: 14),
                Expanded(child: _name(twin, 1 - at, TextAlign.right)),
              ]))),
            ]));
          },
        ))),
        Padding(padding: const EdgeInsets.fromLTRB(18, 18, 18, 0), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const OfflineNote(),
          widget.header,
          const SectionTitle('Chiffre contre chiffre', note: 'Par 90 minutes. Déplacez la ligne entre les deux visages.'),
          for (final (i, g) in widget.gaps.indexed)
            Rise(order: i.clamp(0, 6), child: _Row(line: _line, label: g.label, mine: g.mine, his: g.his, strong: widget.strengths.contains(g.key), names: (his.name, twin.name))),
        ])),
      ]),
      Positioned(top: 0, left: 8, child: SafeArea(child: IconButton(tooltip: 'Retour', onPressed: () => context.pop(), icon: const Icon(Icons.arrow_back_rounded, color: Night.fg), style: IconButton.styleFrom(backgroundColor: Night.bg, fixedSize: const Size(48, 48))))),
      Positioned(left: 0, right: 0, bottom: 0, child: DecoratedBox(decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000B1120), Night.bg], stops: [0, 0.55])), child: SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(18, 26, 18, 12), child: Row(children: [for (final (i, action) in widget.actions.indexed) ...[if (i > 0) const SizedBox(width: 12), Expanded(child: action)]]))))),
    ]);
  }

  Widget _name(Player p, double share, TextAlign align) => Column(
    crossAxisAlignment: align == TextAlign.left ? CrossAxisAlignment.start : CrossAxisAlignment.end,
    mainAxisSize: MainAxisSize.min,
    children: [
      Text(p.name, textAlign: align, maxLines: 3, overflow: TextOverflow.ellipsis, style: display(25, width: lerpDouble(64, 112, share)!)),
      const SizedBox(height: 6),
      Text([?p.club, if (p.marketValue != null) f.money(p.marketValue)].join(', '), textAlign: align, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(13.5, color: Night.muted, height: 1.3)),
    ],
  );
}
