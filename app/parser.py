import ast
import re
from typing import Dict, List, Any

class PythonASTVisitor(ast.NodeVisitor):
    def __init__(self):
        self.nodes = []
        self.edges = []
        self.current_scope = []
        self.defined_functions = set()

    def get_current_parent(self):
        return self.current_scope[-1] if self.current_scope else None

    def visit_ClassDef(self, node):
        class_id = f"class_{node.name}"
        self.nodes.append({
            "id": class_id,
            "type": "class",
            "label": f"class {node.name}"
        })
        
        parent = self.get_current_parent()
        if parent:
            self.edges.append({"from": parent, "to": class_id, "type": "contains"})
            
        for base in node.bases:
            if isinstance(base, ast.Name):
                self.edges.append({"from": class_id, "to": f"class_{base.id}", "type": "inherits"})
        
        self.current_scope.append(class_id)
        self.generic_visit(node)
        self.current_scope.pop()

    def visit_FunctionDef(self, node):
        func_id = f"func_{node.name}"
        label = f"def {node.name}()"
        
        self.defined_functions.add(node.name)
        parent = self.get_current_parent()
        if parent:
            if parent.startswith("class_"):
                class_name = parent.replace("class_", "")
                label = f"{class_name}.{node.name}()"
            self.edges.append({"from": parent, "to": func_id, "type": "contains"})
            
        self.nodes.append({
            "id": func_id,
            "type": "function",
            "label": label
        })
        
        self.current_scope.append(func_id)
        self.generic_visit(node)
        self.current_scope.pop()

    def visit_Call(self, node):
        func_name = None
        if isinstance(node.func, ast.Name):
            func_name = node.func.id
        elif isinstance(node.func, ast.Attribute):
            func_name = node.func.attr
            
        if func_name:
            caller = self.get_current_parent()
            if caller:
                callee_id = f"func_{func_name}"
                self.edges.append({
                    "from": caller,
                    "to": callee_id,
                    "type": "calls"
                })
        self.generic_visit(node)

def parse_python(code: str) -> Dict[str, Any]:
    try:
        tree = ast.parse(code)
        visitor = PythonASTVisitor()
        visitor.visit(tree)
        
        # Filter nodes and duplicate edges
        unique_nodes = {n["id"]: n for n in visitor.nodes}.values()
        unique_edges = []
        seen = set()
        for edge in visitor.edges:
            # Only connect calls to defined functions in this file for clarity
            if edge["type"] == "calls":
                # Ensure the callee exists in our parsed nodes
                if not any(n["id"] == edge["to"] for n in unique_nodes):
                    continue
            key = (edge["from"], edge["to"], edge["type"])
            if key not in seen and edge["from"] != edge["to"]:
                seen.add(key)
                unique_edges.append(edge)
                
        return {
            "graph": {
                "nodes": list(unique_nodes),
                "edges": unique_edges
            }
        }
    except Exception:
        return {"graph": {"nodes": [], "edges": []}}

def parse_other_languages(code: str, language: str) -> Dict[str, Any]:
    # Basic regex parsing fallback to extract functions and classes in JS/C++/Java
    nodes = []
    edges = []
    
    # Simple regexes
    # Classes: class ClassName
    class_matches = re.findall(r'\bclass\s+(\w+)', code)
    for class_name in class_matches:
        nodes.append({
            "id": f"class_{class_name}",
            "type": "class",
            "label": f"class {class_name}"
        })
        
    # Functions: function funcName( or returnType funcName( (C/C++)
    func_matches = re.findall(r'\b(?:function\s+|def\s+|public\s+|private\s+|static\s+|\w+\s+)?(\w+)\s*\([^)]*\)\s*\{', code)
    keywords = {'if', 'for', 'while', 'switch', 'catch', 'main', 'class', 'public', 'private', 'return', 'void', 'int', 'float', 'double', 'char', 'string'}
    for func in func_matches:
        if func not in keywords and not func.isdigit():
            nodes.append({
                "id": f"func_{func}",
                "type": "function",
                "label": f"{func}()"
            })
            
    # Connect functions to classes if class is defined
    if class_matches and func_matches:
        for func in func_matches:
            if func not in keywords and not func.isdigit():
                # Assume functions are members of the first class for simplicity in regex fallback
                edges.append({
                    "from": f"class_{class_matches[0]}",
                    "to": f"func_{func}",
                    "type": "contains"
                })
                
    return {
        "graph": {
            "nodes": nodes,
            "edges": edges
        }
    }

def parse_code_structure(code: str, language: str) -> Dict[str, Any]:
    lang = language.lower()
    if lang == "python":
        return parse_python(code)
    else:
        return parse_other_languages(code, lang)
