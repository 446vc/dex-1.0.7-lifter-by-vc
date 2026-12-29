namespace IronBrew1.Obfuscation
{
    public class ObfuscationSettings
    {
        public bool EncryptStrings;
        public int DecryptTableLen;
        public bool ExtraCompression;

        public bool EnhancedSecurity;
        public bool DynamicOpcodeStructure;

        public string Watermark;
        public string TargetPlatform { get; set; } = "Luau";

        public ObfuscationSettings()
        {
            Watermark = "tungvctung obfuscator - based on IronBrew1"; // changed by tungvctung
            EncryptStrings = true;
            ExtraCompression = false;
            EnhancedSecurity = true;
            DecryptTableLen = 500;
            DynamicOpcodeStructure = true;
            TargetPlatform = "Luau";
        }
    }
}