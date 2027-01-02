// The types a package declares, copied out of its published declarations so
// that they stand by themselves: every other type of the package that one
// names comes along, and what is inferred from a zod schema is written out.
import ts from "typescript";

const COMPILER_OPTIONS = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  skipLibCheck: true,
  noEmit: true,
  types: [],
};

const { NodeBuilderFlags, SymbolFlags, factory } = ts;
const WRITTEN_OUT =
  NodeBuilderFlags.NoTruncation |
  NodeBuilderFlags.InTypeAlias |
  NodeBuilderFlags.MultilineObjectLiterals |
  NodeBuilderFlags.UseStructuralFallback;

/** One program over all of `entries`, which share most of what they load. */
export function openDeclarations(entries) {
  const program = ts.createProgram(entries, COMPILER_OPTIONS);
  return { program, checker: program.getTypeChecker() };
}

const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed });

/** Two spaces a level, where the compiler writes four. */
function narrowed(text) {
  return text.replace(/^ +/gm, ({ length }) =>
    " ".repeat(Math.floor(length / 4) * 2 + (length % 4))
  );
}

/** The comment that stands right above a declaration, if it has one. */
function commentAbove(node) {
  const text = node.getSourceFile().text;
  const ranges = ts.getLeadingCommentRanges(text, node.pos) ?? [];
  const last = ranges.map(({ pos, end }) => text.slice(pos, end)).at(-1);
  return last?.startsWith("/**") ? `${last}\n` : "";
}

/** What a type node names: the last part of `z.infer`. */
function nameIn(node) {
  if (ts.isTypeReferenceNode(node)) return node.typeName;
  if (ts.isExpressionWithTypeArguments(node)) return node.expression;
  return ts.isImportTypeNode(node) ? node.qualifier : undefined;
}

/** The declared types of one package. */
export class Declarations {
  /** `entry` is one of the files `opened` was made with. */
  constructor({ program, checker }, entry, folder) {
    this.program = program;
    this.checker = checker;
    this.folder = folder;
    this.source = program.getSourceFile(entry);
    const module = checker.getSymbolAtLocation(this.source);
    this.exported = new Map(
      checker
        .getExportsOfModule(module)
        .map((symbol) => [symbol.getName(), this.target(symbol)])
    );
    /** The types copied so far, by name. */
    this.copied = new Map();
  }

  /** What `symbol` stands for: an import stands for what it imports. */
  target(symbol) {
    const isAlias = (symbol.flags & SymbolFlags.Alias) !== 0;
    return isAlias ? this.checker.getAliasedSymbol(symbol) : symbol;
  }

  /** The type of what the exported function `name` returns. */
  madeBy(name) {
    const fn = this.exported.get(name);
    const type = this.checker.getTypeOfSymbolAtLocation(fn, this.source);
    return type.getCallSignatures()[0].getReturnType();
  }

  /** The type of the member at `path` below `type`. */
  memberOf(type, path) {
    const step = (held, key) => {
      const member = this.checker.getPropertyOfType(held, key);
      if (member === undefined) throw new Error(`no ${key} of ${path}`);
      return this.checker.getTypeOfSymbolAtLocation(member, this.source);
    };
    return path.reduce(step, type);
  }

  /** Standalone data type, including every local declaration it names. */
  dataType(type) {
    const node = this.checker.typeToTypeNode(type, undefined, WRITTEN_OUT);
    return this.#print(this.#standing(node));
  }

  /** Copy an entry's public types even when no endpoint names them. */
  copyExports(symbols = this.exported.values()) {
    for (const symbol of symbols) {
      if (symbol.flags & (SymbolFlags.TypeAlias | SymbolFlags.Interface))
        this.#copy(symbol);
    }
  }

  /** The type parameters a signature has itself, as text. */
  parametersOf(signature) {
    const own = signature.getDeclaration().typeParameters ?? [];
    return own.map((node) => this.#print(this.#standing(node)));
  }

  /** What a signature returns, as text; its types are copied. */
  returned(signature) {
    const { type: declared, typeParameters } = signature.getDeclaration();
    const isWhole =
      declared !== undefined &&
      (typeParameters !== undefined || !this.#hasParameter(declared));
    const node = isWhole
      ? declared
      : this.checker.typeToTypeNode(
          signature.getReturnType(),
          undefined,
          NodeBuilderFlags.NoTruncation
        );
    return this.#print(this.#standing(node));
  }

  /** What one parameter of a signature takes, as text; its types are copied. */
  parameterType(signature, index = 0) {
    const declaration = signature.getDeclaration();
    const parameter = declaration.parameters[index];
    if (parameter === undefined) return undefined;
    const { type: declared } = parameter;
    const { typeParameters } = declaration;
    const isWhole =
      declared !== undefined &&
      (typeParameters !== undefined || !this.#hasParameter(declared));
    const node = isWhole
      ? declared
      : this.checker.typeToTypeNode(
          this.checker.getTypeOfSymbolAtLocation(
            signature.getParameters()[index],
            this.source
          ),
          undefined,
          NodeBuilderFlags.NoTruncation
        );
    return this.#print(this.#standing(node));
  }

  /** Whether the node names a type parameter, which is nothing by itself. */
  #hasParameter(node) {
    const name = nameIn(node);
    const symbol = name && this.#symbolOf(name);
    if (symbol && (symbol.flags & SymbolFlags.TypeParameter) !== 0) return true;
    return ts.forEachChild(node, (child) => this.#hasParameter(child)) ?? false;
  }

  #symbolOf(name) {
    // The compiler gives the names it writes itself their symbol.
    const symbol = this.checker.getSymbolAtLocation(name) ?? name.symbol;
    if (symbol === undefined) throw new Error(`${name.text}: no such type`);
    return this.target(symbol);
  }

  #print(node) {
    const text = printer.printNode(
      ts.EmitHint.Unspecified,
      node,
      ts.getOriginalNode(node).getSourceFile() ?? this.source
    );
    return narrowed(text);
  }

  /** The node with nothing in it that only the package knows. */
  #standing(node) {
    const visit = (context) => (root) => {
      const inside = (child) => {
        const seen = this.#reference(child);
        if (seen === undefined)
          return ts.visitEachChild(child, inside, context);
        return seen.expanded ? inside(seen.expanded) : seen.named(inside);
      };
      return inside(root);
    };
    return ts.transform(node, [visit]).transformed[0];
  }

  /**
   * What becomes of a node that names a type: another node to go on with, or
   * the same by the name its type is copied under.
   */
  #reference(node) {
    const replacement = this.replaceReference?.(node);
    if (replacement) return replacement;
    if (ts.isTypeQueryNode(node)) return { expanded: this.#writtenOut(node) };
    const name = nameIn(node);
    if (name === undefined) return undefined;
    const symbol = this.#symbolOf(name);
    const home = symbol.declarations?.[0]?.getSourceFile();
    const isGlobal = home && this.program.isSourceFileDefaultLibrary(home);
    if (isGlobal || (symbol.flags & SymbolFlags.TypeParameter) !== 0) {
      return undefined;
    }
    if (!home?.fileName.startsWith(this.folder)) {
      return { expanded: this.#writtenOut(node) };
    }
    this.#copy(symbol);
    const own = factory.createIdentifier(symbol.getName());
    return { named: (inside) => this.#renamed(node, own, inside) };
  }

  #renamed(node, name, inside) {
    const given = ts.visitNodes(node.typeArguments, inside);
    if (ts.isExpressionWithTypeArguments(node)) {
      return factory.updateExpressionWithTypeArguments(node, name, given);
    }
    if (ts.isTypeReferenceNode(node)) {
      return factory.updateTypeReferenceNode(node, name, given);
    }
    return factory.createTypeReferenceNode(name, given);
  }

  #writtenOut(node) {
    const type = this.checker.getTypeFromTypeNode(node);
    return this.checker.typeToTypeNode(type, undefined, WRITTEN_OUT);
  }

  /** Copy a type of the package, and with it every other it names. */
  #copy(symbol) {
    const name = symbol.getName();
    const known = this.copied.get(name);
    if (known !== undefined) {
      if (known.symbol === symbol) return;
      throw new Error(`${this.folder} has two types called ${name}`);
    }
    const copy = { symbol, text: "" };
    this.copied.set(name, copy);
    copy.text = symbol.declarations
      .map((node) => {
        const isType =
          ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node);
        if (!isType) throw new Error(`${name} is no type`);
        const text = this.#print(this.#standing(node));
        return narrowed(commentAbove(node)) + text;
      })
      .join("\n");
  }
}
