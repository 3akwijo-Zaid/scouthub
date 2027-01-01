import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/cut_out.dart';
import '../../shared/services.dart';
import '../../shared/stadium.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import '../../shared/widgets.dart';
import 'formations.dart';

/// The followed players as a team, made by hand: carried from the touchline to the grass, swapped, sent back.
/// With [squad], the players of a real [club], the most used first: a team to look at and to change, not kept.
class ElevenPage extends StatefulWidget {
  const ElevenPage({super.key, this.club, this.squad, this.initialFormation, this.initialTeam});

  final String? club;
  final List<Player>? squad;
  final String? initialFormation;
  final List<int?>? initialTeam;

  @override
  State<ElevenPage> createState() => _ElevenPageState();
}

class _ElevenPageState extends State<ElevenPage> {
  static const _kept = 'onze';
  final _stage = StadiumController();
  final _names = formations.keys.toList();
  late final PageController _wheel;
  Map<int, Player> _squad = const {};
  late String _formation;
  late List<int?> _team;
  bool _ready = false, _onTarget = false;

  List<Slot> get _slots => formations[_formation]!;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_ready) return;
    _ready = true;
    if (widget.squad != null) {
      _squad = {for (final p in widget.squad!) p.id: p};
      final realFormation = widget.initialFormation != null && formations.containsKey(widget.initialFormation) ? widget.initialFormation! : null;
      final realTeam = widget.initialTeam != null && widget.initialTeam!.length == 11 ? widget.initialTeam! : null;
      _formation = realFormation ?? usualFormation(widget.squad!);
      _team = realTeam ?? firstEleven(_slots, widget.squad!);
      // if real team provided but formation didn't match known keys, fall back safely
      if (_team.length != 11) _team = firstEleven(_slots, widget.squad!);
      _wheel = PageController(initialPage: _names.indexOf(_formation), viewportFraction: 0.42);
      return;
    }
    final services = Services.of(context), pocket = services.api.pocket;
    final known = {for (final p in pocket?.players() ?? const <Player>[]) p.id: p};
    _squad = {
      for (final i in services.watchlist.items ?? const <WatchItem>[])
        i.playerId: Player(id: i.playerId, name: i.name, position: i.position, subPosition: known[i.playerId]?.subPosition, club: i.club, age: i.age, marketValue: i.marketValue),
    };
    final saved = pocket?.find(_kept);
    _formation = '4-3-3';
    _team = firstEleven(_slots, _squad.values.toList());
    if (saved is Map && formations.containsKey(saved['formation'])) {
      final team = [for (final id in saved['team'] as List? ?? const []) id is int && _squad.containsKey(id) ? id : null];
      if (team.length == 11 && team.any((id) => id != null)) {
        _formation = saved['formation'] as String;
        _team = team;
      }
    }
    _wheel = PageController(initialPage: _names.indexOf(_formation), viewportFraction: 0.42);
  }

  @override
  void dispose() {
    _wheel.dispose();
    super.dispose();
  }

  void _keep() {
    if (widget.squad == null) Services.of(context).api.pocket?.keep(_kept, {'formation': _formation, 'team': _team});
  }

  void _turnTo(int page) {
    final name = _names[page % _names.length];
    if (name == _formation) return;
    HapticFeedback.selectionClick();
    setState(() {
      _team = reshape(_slots, _team, formations[name]!);
      _formation = name;
    });
    _keep();
  }

  void _spin(int by) {
    final to = (_names.indexOf(_formation) + by).clamp(0, _names.length - 1);
    if (calm(context)) {
      _wheel.jumpToPage(to);
    } else {
      _wheel.animateToPage(to, duration: const Duration(milliseconds: 420), curve: Curves.easeOutBack);
    }
  }

  void _swap(int from, int to) {
    setState(() {
      final moved = _team[from];
      _team[from] = _team[to];
      _team[to] = moved;
    });
    _keep();
  }

  void _bringIn(int id, int slot) {
    HapticFeedback.heavyImpact();
    setState(() => _team[slot] = id);
    _keep();
  }

  void _sendBack(int slot) {
    HapticFeedback.mediumImpact();
    setState(() => _team[slot] = null);
    _keep();
  }

  /// Without carrying anybody: the first place of his line, empty if possible.
  void _pressed(Player p) {
    final own = firstEleven(_slots, [p]).indexWhere((id) => id != null);
    final free = [for (final (i, id) in _team.indexed) if (id == null) i];
    final slot = own >= 0 && _team[own] == null ? own : free.isNotEmpty ? free.first : (own < 0 ? 10 : own);
    _bringIn(p.id, slot);
  }

  void _tapped(int slot) {
    final id = _team[slot];
    if (id != null) {
      context.push('/joueurs/$id');
      return;
    }
    final bench = _bench;
    if (bench.isEmpty) {
      toast(context, 'Tout le monde joue déjà. ${widget.squad == null ? 'Suivez d’autres joueurs pour ce poste' : 'Personne d’autre dans l’effectif'} : ${f.role(_slots[slot].role).toLowerCase()}.');
    } else {
      toast(context, 'Portez un joueur du banc jusqu’à ce maillot.');
    }
  }

  List<Player> get _bench => [for (final p in _squad.values) if (!_team.contains(p.id)) p];

  @override
  Widget build(BuildContext context) {
    final playing = [for (final id in _team) ?_squad[id]], bench = _bench;
    final value = playing.fold<int>(0, (sum, p) => sum + (p.marketValue ?? 0));
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 4, 18, 0),
              child: Row(
                children: [
                  IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/suivis'), icon: const Icon(Icons.arrow_back_rounded)),
                  Expanded(child: StretchTitle(widget.club ?? 'Votre onze', size: 28, maxLines: 1)),
                  IconButton(tooltip: widget.club == null ? 'Voir le onze d’un club' : 'Changer de club', onPressed: () => widget.club == null ? context.push('/clubs') : context.pushReplacement('/clubs'), icon: const Icon(Icons.shield_rounded, color: Night.accent)),
                  const SizedBox(width: 6),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(playing.isEmpty ? '' : f.money(value), style: display(21, width: 92)),
                      const SizedBox(height: 3),
                      Text('${playing.length} sur 11', style: type(13, color: Night.muted)),
                    ],
                  ),
                ],
              ),
            ),
            Expanded(
              child: Stadium(
                controller: _stage,
                slots: _slots,
                lineup: [for (final id in _team) id == null ? null : (id: id, name: _squad[id]!.name)],
                onMove: _swap,
                onBench: _sendBack,
                onTap: _tapped,
                onTurn: _spin,
              ),
            ),
            _dial(),
            _touchline(bench),
          ],
        ),
      ),
    );
  }

  /// The formation is a wheel to push with the thumb; it clicks at each notch.
  Widget _dial() => SizedBox(
    height: 62,
    child: PageView.builder(
      controller: _wheel,
      onPageChanged: _turnTo,
      itemCount: _names.length,
      itemBuilder: (context, i) => AnimatedBuilder(
        animation: _wheel,
        builder: (context, _) {
          final page = _wheel.hasClients && _wheel.position.haveDimensions ? _wheel.page! : _names.indexOf(_formation).toDouble();
          final far = (page - i).abs().clamp(0.0, 1.0);
          return Semantics(
            button: true,
            selected: _names[i] == _formation,
            label: 'Formation ${_names[i]}',
            excludeSemantics: true,
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => _spin(i - _names.indexOf(_formation)),
              child: Center(
                child: Transform(
                  alignment: Alignment.center,
                  transform: Matrix4.identity()
                    ..setEntry(3, 2, 0.0022)
                    ..rotateY((page - i).clamp(-1.0, 1.0) * -0.9),
                  child: FittedBox(child: Text(_names[i], maxLines: 1, style: display(48 - far * 20, width: 74, color: Color.lerp(Night.fg, Night.muted.withValues(alpha: 0.55), far)!))),
                ),
              ),
            ),
          );
        },
      ),
    ),
  );

  Widget _touchline(List<Player> bench) => DecoratedBox(
    decoration: BoxDecoration(
      gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: _onTarget ? [Night.accent.withValues(alpha: 0.18), Night.bg] : const [Night.bg, Night.bg]),
      border: const Border(top: BorderSide(color: Color(0xB3FFFFFF), width: 3)),
    ),
    child: SizedBox(
      height: 138 + MediaQuery.paddingOf(context).bottom,
      child: bench.isEmpty
          ? Padding(
              padding: const EdgeInsets.fromLTRB(22, 26, 22, 0),
              child: Text(_squad.isEmpty ? 'Suivez des joueurs : ils s’échauffent ici.' : 'Le banc est vide. Ramenez un joueur ici pour le sortir.', textAlign: TextAlign.center, style: type(15, color: Night.muted, height: 1.45)),
            )
          : ListView.builder(
              scrollDirection: Axis.horizontal,
              clipBehavior: Clip.none,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              itemCount: bench.length,
              itemBuilder: (context, i) => _warming(bench[i]),
            ),
    ),
  );

  Widget _warming(Player p) {
    final face = (id: p.id, name: p.name);
    final rest = SizedBox(
      width: 98,
      child: Column(
        children: [
          CutOut(face: face, size: 84),
          Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(13.5, weight: 780, width: 88)),
          const SizedBox(height: 2),
          Text(f.role(p.role), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(12, color: Night.muted, width: 88)),
        ],
      ),
    );
    return Semantics(
      button: true,
      label: '${p.name}, ${f.role(p.role)}',
      hint: 'Touchez pour le faire entrer, ou portez-le sur le terrain',
      excludeSemantics: true,
      // up lifts him, sideways scrolls the bench
      child: Draggable<int>(
        data: p.id,
        affinity: Axis.vertical,
        dragAnchorStrategy: (_, _, _) => const Offset(64, 118),
        feedback: Services(
          api: Services.of(context).api, session: Services.of(context).session, outbox: Services.of(context).outbox, watchlist: Services.of(context).watchlist,
          requests: Services.of(context).requests, pictures: Services.of(context).pictures, tilt: Services.of(context).tilt, notifications: Services.of(context).notifications,
          child: CutOut(face: face, size: 128),
        ),
        childWhenDragging: Opacity(opacity: 0.25, child: rest),
        onDragStarted: () {
          HapticFeedback.mediumImpact();
          setState(() => _onTarget = true);
        },
        onDragUpdate: (d) => _stage.hover(d.globalPosition),
        onDragEnd: (d) {
          final finger = d.offset + const Offset(64, 118), slot = _stage.hover(finger);
          if (slot != null) {
            _stage.enterAt(finger);
            _bringIn(p.id, slot);
          }
          _stage.hover(null);
          setState(() => _onTarget = false);
        },
        child: GestureDetector(onTap: () => _pressed(p), child: rest),
      ),
    );
  }
}
