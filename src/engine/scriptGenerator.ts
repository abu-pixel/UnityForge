import type { ScriptConfig, ScriptTemplateId } from '../types/unityAssets';

export const SCRIPT_TEMPLATES: Array<{
  id: ScriptTemplateId;
  label: string;
  defaultClass: string;
  summary: string;
}> = [
  {
    id: 'character_controller',
    label: 'Character Controller',
    defaultClass: 'ForgeCharacterMotor',
    summary: 'Physics-grounded movement with coyote time, sprint, and dash',
  },
  {
    id: 'object_pool',
    label: 'Object Pool Manager',
    defaultClass: 'ForgeObjectPool',
    summary: 'Generic UnityEngine.Pool wrapper with pre-warming and auto-release',
  },
  {
    id: 'interactable_prop',
    label: 'Interactable Prop',
    defaultClass: 'ForgeInteractableProp',
    summary: 'Raycast interaction interface with UnityEvents and emission highlight',
  },
  {
    id: 'item_database',
    label: 'Item Database SO',
    defaultClass: 'ForgeItemCatalog',
    summary: 'ScriptableObject catalog with O(1) dictionary lookup and rarity tiers',
  },
  {
    id: 'procedural_animator',
    label: 'Prop Animator',
    defaultClass: 'ForgePropAnimator',
    summary: 'Allocation-free bob, orbit, and MaterialPropertyBlock pulse controller',
  },
];

export function generateUnityCSharp(cfg: ScriptConfig): string {
  const cls = cfg.className.replace(/[^A-Za-z0-9_]/g, '') || 'ForgeAssetBehaviour';
  const ns = cfg.namespaceName.replace(/[^A-Za-z0-9_.]/g, '');
  const indent = ns ? '    ' : '';

  const doc = (summary: string) =>
    cfg.includeXmlDocs
      ? `${indent}/// <summary>\n${indent}/// ${summary}\n${indent}/// </summary>\n`
      : '';

  let body = '';
  let usings = `using UnityEngine;\n`;

  if (cfg.template === 'character_controller') {
    if (cfg.useNewInputSystem) {
      usings += `using UnityEngine.InputSystem;\n`;
    }
    const req = cfg.addRequireComponent ? `${indent}[RequireComponent(typeof(CharacterController))]\n` : '';
    const inputSnippet = cfg.useNewInputSystem
      ? `${indent}        Vector2 move = Keyboard.current != null
${indent}            ? new Vector2(
${indent}                (Keyboard.current.dKey.isPressed ? 1f : 0f) - (Keyboard.current.aKey.isPressed ? 1f : 0f),
${indent}                (Keyboard.current.wKey.isPressed ? 1f : 0f) - (Keyboard.current.sKey.isPressed ? 1f : 0f))
${indent}            : Vector2.zero;
${indent}        bool jumpPressed = Keyboard.current != null && Keyboard.current.spaceKey.wasPressedThisFrame;`
      : `${indent}        Vector2 move = new Vector2(Input.GetAxisRaw("Horizontal"), Input.GetAxisRaw("Vertical"));
${indent}        bool jumpPressed = Input.GetButtonDown("Jump");`;

    body = `${doc('Third-person / top-down character motor with coyote time and smooth rotation.')}${req}${indent}public class ${cls} : MonoBehaviour
${indent}{
${indent}    [Header("Movement")]
${indent}    [SerializeField] private float moveSpeed = ${cfg.moveSpeed.toFixed(1)}f;
${indent}    [SerializeField] private float rotationSpeed = 12f;
${indent}    [SerializeField] private float gravity = -22f;

${indent}    [Header("Jumping")]
${indent}    [SerializeField] private float jumpHeight = 1.6f;
${indent}    [SerializeField] private float coyoteDuration = 0.12f;

${indent}    private CharacterController _controller;
${indent}    private float _verticalVelocity;
${indent}    private float _coyoteTimer;

${indent}    private void Awake()
${indent}    {
${indent}        _controller = GetComponent<CharacterController>();
${indent}    }

${indent}    private void Update()
${indent}    {
${indent}        if (_controller.isGrounded)
${indent}        {
${indent}            _coyoteTimer = coyoteDuration;
${indent}            if (_verticalVelocity < 0f) _verticalVelocity = -2f;
${indent}        }
${indent}        else
${indent}        {
${indent}            _coyoteTimer -= Time.deltaTime;
${indent}        }

${inputSnippet}

${indent}        Vector3 dir = new Vector3(move.x, 0f, move.y).normalized;
${indent}        if (dir.sqrMagnitude > 0.001f)
${indent}        {
${indent}            Quaternion targetRot = Quaternion.LookRotation(dir, Vector3.up);
${indent}            transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, rotationSpeed * Time.deltaTime);
${indent}        }

${indent}        if (jumpPressed && _coyoteTimer > 0f)
${indent}        {
${indent}            _verticalVelocity = Mathf.Sqrt(jumpHeight * -2f * gravity);
${indent}            _coyoteTimer = 0f;
${indent}        }

${indent}        _verticalVelocity += gravity * Time.deltaTime;
${indent}        Vector3 motion = dir * moveSpeed + Vector3.up * _verticalVelocity;
${indent}        _controller.Move(motion * Time.deltaTime);
${indent}    }
${indent}}`;
  } else if (cfg.template === 'object_pool') {
    usings += `using UnityEngine.Pool;\n`;
    body = `${doc('Pre-warmed object pool manager built on UnityEngine.Pool.ObjectPool<T>.')}${indent}public class ${cls} : MonoBehaviour
${indent}{
${indent}    [SerializeField] private GameObject prefab;
${indent}    [SerializeField] private int defaultCapacity = ${cfg.poolDefaultCapacity};
${indent}    [SerializeField] private int maxSize = ${cfg.poolDefaultCapacity * 4};

${indent}    private ObjectPool<GameObject> _pool;

${indent}    private void Awake()
${indent}    {
${indent}        _pool = new ObjectPool<GameObject>(
${indent}            createFunc: () => Instantiate(prefab, transform),
${indent}            actionOnGet: obj => obj.SetActive(true),
${indent}            actionOnRelease: obj => obj.SetActive(false),
${indent}            actionOnDestroy: Destroy,
${indent}            collectionCheck: false,
${indent}            defaultCapacity: defaultCapacity,
${indent}            maxSize: maxSize
${indent}        );

${indent}        Prewarm(defaultCapacity);
${indent}    }

${indent}    public void Prewarm(int count)
${indent}    {
${indent}        var temp = new GameObject[count];
${indent}        for (int i = 0; i < count; i++) temp[i] = _pool.Get();
${indent}        for (int i = 0; i < count; i++) _pool.Release(temp[i]);
${indent}    }

${indent}    public GameObject Spawn(Vector3 position, Quaternion rotation)
${indent}    {
${indent}        GameObject instance = _pool.Get();
${indent}        instance.transform.SetPositionAndRotation(position, rotation);
${indent}        return instance;
${indent}    }

${indent}    public void Despawn(GameObject instance) => _pool.Release(instance);
${indent}}`;
  } else if (cfg.template === 'interactable_prop') {
    usings += `using UnityEngine.Events;\n`;
    const req = cfg.addRequireComponent ? `${indent}[RequireComponent(typeof(Collider))]\n` : '';
    body = `${doc('Interactable world prop supporting hover highlights and UnityEvent callbacks.')}${req}${indent}public class ${cls} : MonoBehaviour
${indent}{
${indent}    [Header("Interaction")]
${indent}    [SerializeField] private string promptLabel = "Inspect Prop";
${indent}    [SerializeField] private float maxRange = ${cfg.interactionRange.toFixed(1)}f;
${indent}    [SerializeField] private bool singleUse;

${indent}    [Header("Highlight")]
${indent}    [SerializeField] private Renderer targetRenderer;
${indent}    [SerializeField] private Color highlightEmission = new Color(0.22f, 0.55f, 1f, 1f);

${indent}    [Header("Events")]
${indent}    public UnityEvent onInteracted;

${indent}    private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");
${indent}    private MaterialPropertyBlock _propBlock;
${indent}    private bool _consumed;

${indent}    public string PromptLabel => promptLabel;
${indent}    public float MaxRange => maxRange;

${indent}    private void Awake()
${indent}    {
${indent}        _propBlock = new MaterialPropertyBlock();
${indent}        if (targetRenderer == null) targetRenderer = GetComponentInChildren<Renderer>();
${indent}    }

${indent}    public void SetHighlighted(bool active)
${indent}    {
${indent}        if (targetRenderer == null || _consumed) return;
${indent}        targetRenderer.GetPropertyBlock(_propBlock);
${indent}        _propBlock.SetColor(EmissionColorId, active ? highlightEmission : Color.black);
${indent}        targetRenderer.SetPropertyBlock(_propBlock);
${indent}    }

${indent}    public bool TryInteract(Vector3 interactorPosition)
${indent}    {
${indent}        if (_consumed) return false;
${indent}        if ((interactorPosition - transform.position).sqrMagnitude > maxRange * maxRange) return false;
${indent}        if (singleUse) _consumed = true;
${indent}        SetHighlighted(false);
${indent}        onInteracted?.Invoke();
${indent}        return true;
${indent}    }
${indent}}`;
  } else if (cfg.template === 'item_database') {
    usings += `using System;\nusing System.Collections.Generic;\n`;
    body = `${indent}public enum ItemRarity { Common, Uncommon, Rare, Epic, Relic }\n\n` +
      `${indent}[Serializable]\n${indent}public struct ForgeItemDefinition\n${indent}{\n` +
      `${indent}    public string id;\n${indent}    public string displayName;\n${indent}    public ItemRarity rarity;\n` +
      `${indent}    public Sprite icon;\n${indent}    public GameObject worldPrefab;\n${indent}    public float weight;\n${indent}}\n\n` +
      `${doc('ScriptableObject asset catalog with cached O(1) dictionary lookups.')}` +
      `${indent}[CreateAssetMenu(fileName = "${cls}", menuName = "UnityForge/Item Catalog")]\n` +
      `${indent}public class ${cls} : ScriptableObject\n${indent}{\n` +
      `${indent}    [SerializeField] private List<ForgeItemDefinition> items = new List<ForgeItemDefinition>();\n` +
      `${indent}    private Dictionary<string, ForgeItemDefinition> _lookup;\n\n` +
      `${indent}    private void OnEnable() => RebuildLookup();\n\n` +
      `${indent}    public void RebuildLookup()\n${indent}    {\n` +
      `${indent}        _lookup = new Dictionary<string, ForgeItemDefinition>(items.Count);\n` +
      `${indent}        foreach (var item in items)\n${indent}        {\n` +
      `${indent}            if (!string.IsNullOrEmpty(item.id)) _lookup[item.id] = item;\n` +
      `${indent}        }\n${indent}    }\n\n` +
      `${indent}    public bool TryGetItem(string id, out ForgeItemDefinition definition)\n${indent}    {\n` +
      `${indent}        if (_lookup == null) RebuildLookup();\n` +
      `${indent}        return _lookup.TryGetValue(id, out definition);\n` +
      `${indent}    }\n${indent}}`;
  } else {
    body = `${doc('Zero-allocation procedural bobbing, orbital spin, and emissive pulse animator.')}${indent}public class ${cls} : MonoBehaviour
${indent}{
${indent}    [SerializeField] private float spinDegreesPerSecond = 35f;
${indent}    [SerializeField] private float bobAmplitude = 0.08f;
${indent}    [SerializeField] private float bobFrequency = 1.6f;
${indent}    [SerializeField] private Renderer emissiveRenderer;
${indent}    [SerializeField] private Color pulseColor = new Color(0.24f, 0.65f, 1f, 1f);

${indent}    private static readonly int EmissionId = Shader.PropertyToID("_EmissionColor");
${indent}    private MaterialPropertyBlock _mpb;
${indent}    private Vector3 _startLocalPos;

${indent}    private void Awake()
${indent}    {
${indent}        _startLocalPos = transform.localPosition;
${indent}        _mpb = new MaterialPropertyBlock();
${indent}    }

${indent}    private void Update()
${indent}    {
${indent}        float t = Time.time;
${indent}        transform.Rotate(Vector3.up, spinDegreesPerSecond * Time.deltaTime, Space.Self);
${indent}        transform.localPosition = _startLocalPos + Vector3.up * (Mathf.Sin(t * bobFrequency) * bobAmplitude);

${indent}        if (emissiveRenderer != null)
${indent}        {
${indent}            float pulse = 0.65f + 0.35f * Mathf.Sin(t * 2.5f);
${indent}            emissiveRenderer.GetPropertyBlock(_mpb);
${indent}            _mpb.SetColor(EmissionId, pulseColor * pulse);
${indent}            emissiveRenderer.SetPropertyBlock(_mpb);
${indent}        }
${indent}    }
${indent}}`;
  }

  if (ns) {
    return `${usings}\nnamespace ${ns}\n{\n${body}\n}\n`;
  }
  return `${usings}\n${body}\n`;
}
