import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'app_menu.dart';
import 'core/api_client.dart';
import 'core/models.dart';
import 'features/auth/login_page.dart';
import 'features/clubs/club_eleven_page.dart';
import 'features/clubs/club_page.dart';
import 'features/clubs/clubs_page.dart';
import 'features/duel/duel_page.dart';
import 'features/eleven/eleven_page.dart';
import 'features/galaxy/galaxy_page.dart';
import 'features/glossary/glossary_page.dart';
import 'features/heirs/heirs_page.dart';
import 'features/matches/matches_page.dart';
import 'features/matches/match_page.dart';
import 'features/matches/moments.dart';
import 'features/mission/mission_page.dart';
import 'features/observations/notebook_page.dart';
import 'features/observations/observe_page.dart';
import 'features/players/player_file.dart';
import 'features/players/player_page.dart';
import 'features/players/players_page.dart';
import 'features/profile/profile_page.dart';
import 'features/reports/copilot_page.dart';
import 'features/reports/report_page.dart';
import 'features/reports/reports_page.dart';
import 'features/talents/talents_page.dart';
import 'features/transfer/transfer_page.dart';
import 'features/twins/twin_page.dart';
import 'features/watchlist/watchlist_page.dart';
import 'features/watchlist/alerts_page.dart';
import 'shared/flight.dart';
import 'shared/ground.dart';
import 'shared/push.dart';
import 'shared/services.dart';
import 'shared/theme.dart';
import 'shared/tilt.dart';
import 'shared/widgets.dart';


GoRouter buildRouter(Services Function() services, {String start = '/'}) {
  final session = services().session;
  return GoRouter(
    initialLocation: start,
    refreshListenable: session,
    redirect: (_, state) {
      final atLogin = state.matchedLocation == '/connexion';
      if (!session.loggedIn) return atLogin ? null : '/connexion';
      return atLogin ? '/' : null;
    },
    routes: [
      GoRoute(path: '/connexion', pageBuilder: (_, state) => _stripes(state, const Ground(child: LoginPage()))),
      StatefulShellRoute.indexedStack(
        pageBuilder: (_, state, shell) => _stripes(state, Ground(child: MomentsWatch(child: Shell(shell: shell)))),
        branches: [
          StatefulShellBranch(routes: [
            GoRoute(
              path: '/releve',
              builder: (_, state) => HeirsPage(player: int.tryParse(state.uri.queryParameters['joueur'] ?? state.uri.queryParameters['player'] ?? '')),
            ),
          ]),
          StatefulShellBranch(routes: [GoRoute(path: '/', builder: (_, _) => const TalentsPage())]),
          StatefulShellBranch(routes: [GoRoute(path: '/joueurs', builder: (_, _) => const PlayersPage())]),
          StatefulShellBranch(routes: [GoRoute(path: '/suivis', builder: (_, _) => const WatchlistPage())]),
          StatefulShellBranch(routes: [
            GoRoute(
              path: '/copilot',
              builder: (_, state) {
                final q = state.uri.queryParameters;
                return CopilotPage(
                  reports: q['rapports'] != null,
                  reportId: int.tryParse(q['rapport'] ?? ''),
                  write: q.containsKey('ecrire'),
                  playerId: int.tryParse(q['player'] ?? q['joueur'] ?? ''),
                  modele: q['modele'],
                  editingId: int.tryParse(q['modifier'] ?? ''),
                );
              },
            ),
          ]),
          StatefulShellBranch(routes: [GoRoute(path: '/carnet', builder: (_, _) => const NotebookPage())]),
          StatefulShellBranch(routes: [GoRoute(path: '/matchs', builder: (_, _) => const MatchesPage())]),
        ],
      ),
      GoRoute(
        path: '/joueurs/:id',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) {
          final id = int.parse(state.pathParameters['id']!);
          return _stripes(state, Ground(child: PlayerPage(key: ValueKey(id), id: id, opening: state.extra as Opening?)));
        },
      ),
      GoRoute(
        path: '/joueurs/:id/twin',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: TwinPage(id: int.parse(state.pathParameters['id']!)))),
      ),
      GoRoute(
        path: '/joueurs/:id/transfert',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: TransferPage(id: int.parse(state.pathParameters['id']!)))),
      ),
      GoRoute(
        path: '/joueurs/:id/duel',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: DuelPage(id: int.parse(state.pathParameters['id']!), against: int.tryParse(state.uri.queryParameters['contre'] ?? '')))),
      ),
      GoRoute(path: '/clubs', pageBuilder: (_, state) => _stripes(state, const Ground(child: ClubsPage()))),
      GoRoute(
        path: '/clubs/:id',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/clubs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: ClubPage(id: int.parse(state.pathParameters['id']!), name: state.uri.queryParameters['nom'] ?? 'Club'))),
      ),
      GoRoute(
        path: '/clubs/:id/onze',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/clubs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: ClubElevenPage(id: int.parse(state.pathParameters['id']!), name: state.uri.queryParameters['nom'] ?? 'Le onze'))),
      ),
      GoRoute(path: '/glossaire', pageBuilder: (_, state) => _stripes(state, const Ground(child: GlossaryPage()))),
      GoRoute(
        path: '/matchs/:id',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/matchs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: MatchPage(id: int.parse(state.pathParameters['id']!)))),
      ),
      GoRoute(
        path: '/joueurs/:id/remplacer',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: MissionPage(id: int.parse(state.pathParameters['id']!)))),
      ),
      GoRoute(path: '/galaxy', pageBuilder: (_, state) => _stripes(state, Ground(child: GalaxyPage(player: int.tryParse(state.uri.queryParameters['joueur'] ?? ''))))),
      GoRoute(path: '/onze', pageBuilder: (_, state) => _stripes(state, const Ground(child: ElevenPage()))),
      GoRoute(path: '/rapports', pageBuilder: (_, state) => _stripes(state, const Ground(child: ReportsPage()))),
      GoRoute(
        path: '/rapports/:id',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/rapports' : null,
        pageBuilder: (_, state) => _stripes(state, Ground(child: ReportPage(id: int.parse(state.pathParameters['id']!)))),
      ),
      GoRoute(
        path: '/joueurs/:id/rapports',
        redirect: (_, state) => int.tryParse(state.pathParameters['id']!) == null ? '/joueurs' : null,
        pageBuilder: (_, state) => _stripes(
          state,
          Ground(child: ReportsPage(playerId: int.parse(state.pathParameters['id']!), playerName: state.uri.queryParameters['nom'])),
        ),
      ),
      GoRoute(
        path: '/observer',
        pageBuilder: (_, state) => _stripes(
          state,
          Ground(child: switch (state.extra) { final Player p => ObservePage(player: p), final ObservationRequest r => ObservePage(player: r.player, request: r), _ => const ObservePage() }),
        ),
      ),
      GoRoute(path: '/profil', pageBuilder: (_, state) => _stripes(state, const Ground(child: ProfilePage()))),
      GoRoute(path: '/alertes', pageBuilder: (_, state) => _stripes(state, const Ground(child: AlertsPage()))),
    ],
  );
}

/// Pages arrive by the mown stripes of a pitch, one after the other.
Page<void> _stripes(GoRouterState state, Widget child) => CustomTransitionPage(
  key: state.pageKey,
  transitionDuration: const Duration(milliseconds: 460),
  reverseTransitionDuration: const Duration(milliseconds: 300),
  child: child,
  transitionsBuilder: (context, animation, _, child) {
    if (calm(context)) return FadeTransition(opacity: animation, child: child);
    return AnimatedBuilder(animation: animation, child: child, builder: (_, child) => animation.isCompleted ? child! : ClipPath(clipper: _Stripes(animation.value), child: child));
  },
);

class _Stripes extends CustomClipper<Path> {
  const _Stripes(this.t);

  final double t;

  @override
  Path getClip(Size size) {
    const count = 6;
    final path = Path(), width = size.width / count;
    for (var i = 0; i < count; i++) {
      final own = Curves.easeInOutCubic.transform((t * 1.6 - i * 0.12).clamp(0, 1)), height = size.height * own;
      path.addRect(Rect.fromLTWH(i * width - 0.5, i.isEven ? 0 : size.height - height, width + 1, height));
    }
    return path;
  }

  @override
  bool shouldReclip(_Stripes old) => old.t != t;
}

/// The phone bar mirrors the site: Matchs · La relève · Talents · Shortlist · IA · Menu.
/// Joueurs and Carnet stay alive as shell branches, reached through Menu.
class Shell extends StatelessWidget {
  const Shell({super.key, required this.shell});

  final StatefulNavigationShell shell;

  static const branchPaths = ['/releve', '/', '/joueurs', '/suivis', '/copilot', '/carnet', '/matchs'];

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context);
    return Scaffold(
      body: Stack(
        children: [
          shell,
          // the account, above every tab
          SafeArea(
            child: Align(
              alignment: Alignment.topRight,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(0, 4, 12, 0),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _alertsBell(context, services),
                    const SizedBox(width: 8),
                    _account(context, services.session.user?.name ?? ''),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(color: Night.bg, border: Border(top: BorderSide(color: Night.line.withValues(alpha: 0.16)))),
        child: SafeArea(
          top: false,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const OfflineNote(),
              _PhoneBar(shell: shell, onMenu: () => _openMenu(context)),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _openMenu(BuildContext context) async {
    final services = Services.of(context);
    await showAppMenu(
      context,
      currentLocation: branchPaths[shell.currentIndex],
      waiting: services.outbox.waiting.length,
      toSee: services.requests.toSee.length,
      onNavigate: (route) {
        final index = branchPaths.indexOf(route);
        if (index >= 0) {
          shell.goBranch(index, initialLocation: shell.currentIndex == index);
        } else {
          context.push(route);
        }
      },
    );
  }

  Widget _account(BuildContext context, String name) => IconButton(
    tooltip: 'Mon profil',
    onPressed: () => context.push('/profil'),
    style: IconButton.styleFrom(backgroundColor: Night.raised, fixedSize: const Size(46, 46)),
    icon: Text(name.isEmpty ? '?' : name[0].toUpperCase(), style: type(17, weight: 800)),
  );

  Widget _alertsBell(BuildContext context, Services services) => ListenableBuilder(
    listenable: services.watchlist,
    builder: (context, _) {
      final unread = services.watchlist.unread;
      return Stack(
        clipBehavior: Clip.none,
        children: [
          IconButton(
            tooltip: 'Alertes',
            onPressed: () => context.push('/alertes'),
            style: IconButton.styleFrom(backgroundColor: Night.raised, fixedSize: const Size(46, 46)),
            icon: const Icon(Icons.notifications_none_rounded),
          ),
          if (unread > 0)
            Positioned(
              right: -2,
              top: -2,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                decoration: BoxDecoration(color: Night.accent, borderRadius: BorderRadius.circular(999)),
                constraints: const BoxConstraints(minWidth: 20),
                child: Text(unread > 9 ? '9+' : '$unread', textAlign: TextAlign.center, style: type(10, weight: 800, color: Night.bg)),
              ),
            ),
        ],
      );
    },
  );
}

class _BarDestination {
  const _BarDestination(this.index, this.label, {this.icon, this.shirt = false, this.unread = false});

  final int index;
  final String label;
  final IconData? icon;
  final bool shirt;
  final bool unread;
}

class _PhoneBar extends StatelessWidget {
  const _PhoneBar({required this.shell, required this.onMenu});

  final StatefulNavigationShell shell;
  final VoidCallback onMenu;

  static const _destinations = [
    _BarDestination(6, 'Matchs', icon: Icons.sports_soccer_rounded),
    _BarDestination(0, 'La relève', icon: Icons.auto_awesome_rounded),
    _BarDestination(1, 'Talents', icon: Icons.local_fire_department_rounded),
    _BarDestination(3, 'Shortlist', shirt: true, unread: true),
    _BarDestination(4, 'IA', icon: Icons.chat_bubble_outline_rounded),
  ];

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context);
    return SizedBox(
      key: const ValueKey('phone-bar'),
      height: 64,
      child: ListenableBuilder(
        listenable: Listenable.merge([services.watchlist, services.outbox, services.requests]),
        builder: (context, _) {
          final attention = services.outbox.waiting.length + services.requests.toSee.length;
          return Row(
            children: [
              for (final destination in _destinations) _destination(context, destination, services.watchlist.unread),
              _menu(context, attention),
            ],
          );
        },
      ),
    );
  }

  Widget _destination(BuildContext context, _BarDestination destination, int unread) {
    final on = shell.currentIndex == destination.index;
    final color = on ? Night.accent : Night.muted;
    var icon = destination.shirt
        ? ShirtIcon(on: on, color: color, size: 23)
        : Icon(destination.icon, color: color, size: 23);
    if (destination.unread && unread > 0) {
      icon = Badge(
        isLabelVisible: true,
        label: Text('$unread', style: type(9.5, weight: 800)),
        backgroundColor: Night.accent,
        textColor: Night.bg,
        child: icon,
      );
    }
    return Expanded(
      child: Semantics(
        button: true,
        selected: on,
        label: destination.label,
        excludeSemantics: true,
        child: InkResponse(
          onTap: () => shell.goBranch(destination.index, initialLocation: on),
          radius: 40,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              SizedBox(height: 26, child: Center(child: icon)),
              const SizedBox(height: 3),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(destination.label, maxLines: 1, style: type(10.5, weight: on ? 800 : 650, color: color)),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _menu(BuildContext context, int attention) {
    final on = !_destinations.any((destination) => destination.index == shell.currentIndex);
    final color = on ? Night.accent : Night.muted;
    return Expanded(
      child: Semantics(
        button: true,
        selected: on,
        label: 'Menu',
        excludeSemantics: true,
        child: InkResponse(
          onTap: onMenu,
          radius: 40,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              SizedBox(
                height: 26,
                child: Center(
                  child: Badge(
                    isLabelVisible: attention > 0,
                    label: Text(attention > 9 ? '9+' : '$attention', style: type(9.5, weight: 800)),
                    backgroundColor: Night.warn,
                    textColor: Night.bg,
                    child: Icon(Icons.menu_rounded, color: color, size: 23),
                  ),
                ),
              ),
              const SizedBox(height: 3),
              FittedBox(fit: BoxFit.scaleDown, child: Text('Menu', maxLines: 1, style: type(10.5, weight: on ? 800 : 650, color: color))),
            ],
          ),
        ),
      ),
    );
  }
}

/// The app without its start-up, so that tests can build it.
class ScoutHubApp extends StatefulWidget {
  const ScoutHubApp({super.key, required this.services, this.start = '/', this.push});

  /// Wraps the given widget with what the pages need.
  final Services Function(Widget child) services;
  final String start;
  final PushService? push;

  @override
  State<ScoutHubApp> createState() => _ScoutHubAppState();
}

class _ScoutHubAppState extends State<ScoutHubApp> {
  late final Services _services = widget.services(const SizedBox());
  late final _router = buildRouter(() => _services, start: widget.start);
  late final AppLifecycleListener _life;

  @override
  void initState() {
    super.initState();
    _services.session.addListener(_userChanged);
    _services.outbox.addListener(_answered);
    widget.push?.tapped.addListener(_openPush);
    _userChanged();
    _services.tilt.start();
    WidgetsBinding.instance.addPostFrameCallback((_) => _openPush());
    _life = AppLifecycleListener(
      onResume: () {
        _services.tilt.start();
        _services.outbox.flush(); // back from the tunnel of the stadium
        if (_services.session.user != null) {
          _services.watchlist.load().catchError((Object _) {}); // the goals scored meanwhile
          final push = widget.push;
          if (push != null) push.sync().catchError((Object _) {});
        }
      },
      onPause: _services.tilt.stop,
    );
  }

  void _openPush() {
    final push = widget.push, data = push?.tapped.value;
    if (push == null || data == null) return;
    push.tapped.value = null;
    if (_services.session.user == null) return;
    final matchId = data['matchId'], playerId = data['playerId'];
    final route = matchId != null && matchId.isNotEmpty
        ? '/matchs/$matchId'
        : playerId != null && playerId.isNotEmpty
            ? '/joueurs/$playerId'
            : '/alertes';
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _router.push(route);
    });
  }

  int _sent = 0;

  /// An observation has reached the server: it may answer a request.
  void _answered() {
    if (_services.outbox.sent == _sent) return;
    _sent = _services.outbox.sent;
    _services.requests.load().catchError((Object _) {});
  }

  void _userChanged() {
    final user = _services.session.user;
    _services.outbox.open(user?.email);
    if (user == null) {
      _services.watchlist.clear();
      _services.requests.clear();
      _services.api.pocket?.clear();
    } else {
      _services.requests.load().catchError((Object _) {}); // the notebook asks again
      _services.watchlist.load().then((_) => _pack()).catchError((Object _) {}); // the page itself will say so
      final push = widget.push;
      if (push != null) push.sync().catchError((Object _) {});
    }
  }

  /// Puts the followed players in the phone, before the stadium and its bad network.
  Future<void> _pack() async {
    final api = _services.api, pocket = api.pocket, user = _services.session.user;
    if (pocket == null) return;
    for (final item in (_services.watchlist.items ?? const <WatchItem>[]).take(20)) {
      if (api.offline.value || _services.session.user != user) return;
      if (pocket.has(ApiClient.keyOf('/players/${item.playerId}'))) continue;
      try {
        await loadPlayer(api, item.playerId);
        await _services.pictures.photo(item.playerId);
      } on ApiError {
        // the next one may answer
      }
    }
  }

  @override
  void dispose() {
    widget.push?.tapped.removeListener(_openPush);
    _services.session.removeListener(_userChanged);
    _services.outbox.removeListener(_answered);
    _life.dispose();
    _services.tilt.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.services(
    MaterialApp.router(title: 'ScoutHub', debugShowCheckedModeBanner: false, theme: buildTheme(), routerConfig: _router),
  );
}
