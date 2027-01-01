import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import 'google.dart';

/// Log in or open an account. The address of the server can be changed here: the API runs on a laptop.
class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController(), _email = TextEditingController(), _password = TextEditingController();
  bool _new = false, _busy = false, _hidden = true;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
    } on ApiError catch (e) {
      if (mounted) setState(() => _error = e.message);
    } on GoogleProblem catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
    if (mounted) setState(() => _busy = false);
  }

  void _submit() {
    if (!_form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    final session = Services.of(context).session;
    _run(() => _new ? session.register(_name.text, _email.text, _password.text) : session.login(_email.text, _password.text));
  }

  Future<void> _google() {
    final session = Services.of(context).session;
    return _run(() async {
      final id = await session.googleClientId();
      if (id == null) {
        throw GoogleProblem(
          'La connexion Google n’est pas encore activée : il manque ${onIphone ? 'GOOGLE_IOS_CLIENT_ID' : 'GOOGLE_CLIENT_ID'} dans le fichier .env du serveur. En attendant, utilisez votre e-mail.',
        );
      }
      final credential = await askGoogle(id);
      if (credential == null) return;
      try {
        await session.google(credential);
      } on ApiError catch (e) {
        if (e.status != 409 || !mounted) rethrow;
        final password = await _askPassword();
        if (password != null) await session.google(credential, password: password);
      }
    });
  }

  Future<String?> _askPassword() => showDialog<String>(
    context: context,
    builder: (_) => const _Ask(
      title: 'Relier Google',
      text: 'Vous avez déjà un compte avec cette adresse. Saisissez son mot de passe une fois : ensuite, Google suffira.',
      action: 'Relier',
      secret: true,
      decoration: InputDecoration(labelText: 'Mot de passe ScoutHub'),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final notice = Services.of(context).session.notice;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _form,
                child: AutofillGroup(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const SizedBox(height: 12),
                      Row(children: [
                        Container(width: 44, height: 44, decoration: BoxDecoration(color: Night.accent.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(14)), child: const Icon(Icons.sports_soccer_rounded, color: Night.accent)),
                        const SizedBox(width: 12),
                        Text('ScoutHub', style: display(28)),
                      ]),
                      const SizedBox(height: 28),
                      Text(_new ? 'Créer un compte' : 'Bon retour.', style: display(34, width: 110)),
                      const SizedBox(height: 8),
                      Text(_new ? 'Rejoins ton espace scouting.' : 'Connecte-toi pour retrouver tes joueurs et tes matchs.', style: type(15, color: Night.muted, height: 1.45)),
                      const SizedBox(height: 28),
                      if (_error ?? notice case final String message)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 16),
                          child: Semantics(
                            liveRegion: true,
                            child: Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(color: const Color(0xFF331C2A), borderRadius: BorderRadius.circular(14)),
                              child: Text(message, style: type(15, color: Night.down, height: 1.4)),
                            ),
                          ),
                        ),
                      if (_new) ...[
                        TextFormField(
                          controller: _name, textCapitalization: TextCapitalization.words, textInputAction: TextInputAction.next, autofillHints: const [AutofillHints.name],
                          decoration: const InputDecoration(labelText: 'Nom complet'),
                        ),
                        const SizedBox(height: 14),
                      ],
                      TextFormField(
                        controller: _email, keyboardType: TextInputType.emailAddress, autocorrect: false, textInputAction: TextInputAction.next, autofillHints: const [AutofillHints.email],
                        decoration: const InputDecoration(labelText: 'E-mail'),
                        validator: (v) => (v ?? '').contains('@') ? null : 'Saisissez votre adresse e-mail.',
                      ),
                      const SizedBox(height: 14),
                      TextFormField(
                        controller: _password, obscureText: _hidden, textInputAction: TextInputAction.done, onFieldSubmitted: (_) => _submit(),
                        autofillHints: [_new ? AutofillHints.newPassword : AutofillHints.password],
                        decoration: InputDecoration(
                          labelText: 'Mot de passe',
                          suffixIcon: IconButton(
                            tooltip: _hidden ? 'Afficher le mot de passe' : 'Masquer le mot de passe',
                            onPressed: () => setState(() => _hidden = !_hidden),
                            icon: Icon(_hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined, color: Night.muted),
                          ),
                        ),
                        validator: (v) => (v ?? '').isEmpty ? 'Saisissez votre mot de passe.' : _new && v!.length < 8 ? '8 caractères minimum.' : null,
                      ),
                      const SizedBox(height: 20),
                      FilledButton(onPressed: _busy ? null : _submit, child: Text(_busy ? 'Un instant…' : _new ? 'Créer mon compte' : 'Se connecter')),
                      const SizedBox(height: 10),
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: const Color(0xFF1F1F1F)),
                        onPressed: _busy ? null : _google,
                        child: const Text('Continuer avec Google'),
                      ),
                      const SizedBox(height: 10),
                      TextButton(
                        onPressed: () => setState(() {
                          _new = !_new;
                          _error = null;
                        }),
                        child: Text(_new ? 'J’ai déjà un compte' : 'Créer un compte'),
                      ),
                      const SizedBox(height: 8),
                      const ServerTile(),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Address of the server, and a way to change it.
class ServerTile extends StatefulWidget {
  const ServerTile({super.key});

  @override
  State<ServerTile> createState() => _ServerTileState();
}

class _ServerTileState extends State<ServerTile> {
  Future<void> _change() async {
    final api = Services.of(context).api;
    final value = await showDialog<String>(
      context: context,
      builder: (_) => _Ask(
        title: 'Adresse du serveur',
        text: 'Celle de l’ordinateur qui fait tourner ScoutHub, sur le même Wi-Fi que ce téléphone.',
        action: 'Utiliser',
        initial: api.serverChosen ? Uri.parse(api.server).authority : '',
        decoration: const InputDecoration(hintText: '192.168.1.20:8080'),
      ),
    );
    if (value == null || !mounted) return;
    try {
      await api.setServer(value);
    } on FormatException {
      if (mounted) toast(context, 'Cette adresse n’est pas valide. Exemple : 192.168.1.20:8080');
      return;
    }
    if (!mounted) return;
    setState(() {});
    if (await attempt(context, () => api.get<Object?>('/auth/google')) && mounted) toast(context, 'Le serveur répond.');
  }

  @override
  Widget build(BuildContext context) {
    final api = Services.of(context).api;
    if (onIphone && !api.serverChosen) {
      return Padding(
        padding: const EdgeInsets.only(top: 6),
        child: OutlinedButton(onPressed: _change, child: const Text('Indiquer l’adresse du serveur')),
      );
    }
    return TextButton(onPressed: _change, child: Text('Serveur : ${Uri.parse(api.server).authority}', style: type(14, color: Night.muted)));
  }
}

/// A dialog that asks for one line of text. It keeps its field until it has finished closing.
class _Ask extends StatefulWidget {
  const _Ask({required this.title, required this.text, required this.action, required this.decoration, this.initial = '', this.secret = false});

  final String title, text, action, initial;
  final InputDecoration decoration;
  final bool secret;

  @override
  State<_Ask> createState() => _AskState();
}

class _AskState extends State<_Ask> {
  late final _typed = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _typed.dispose();
    super.dispose();
  }

  void _done() => Navigator.pop(context, _typed.text);

  @override
  Widget build(BuildContext context) => AlertDialog(
    scrollable: true, // the keyboard leaves little room on a small phone
    title: Text(widget.title),
    content: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(widget.text),
        const SizedBox(height: 16),
        TextField(
          controller: _typed, autofocus: true, autocorrect: false, obscureText: widget.secret, decoration: widget.decoration,
          keyboardType: widget.secret ? null : TextInputType.url, onSubmitted: (_) => _done(),
        ),
      ],
    ),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context), child: const Text('Annuler')),
      TextButton(onPressed: _done, child: Text(widget.action)),
    ],
  );
}
